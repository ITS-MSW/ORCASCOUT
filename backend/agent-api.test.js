import { describe, expect, test } from "bun:test";
import { getFunctionName } from "convex/server";
import * as agentApi from "./convex/agentApi";
import * as apiKeys from "./convex/apiKeys";
import { backend, createKey, signedInUser } from "./agent-api/test-backend.js";
import { generateApiKey, hashApiKey, isApiKey, keyStart, requestKey } from "./agent-api/keys";
import { cleanListingUrl, listingKey, matchesSearch, parseImportInput, parseJobInput, parseJobUpdate, parseListQuery, sameListing } from "./agent-api/job-input";

const request = (path, { key, method = "GET", body } = {}) =>
  new Request("https://example.convex.site" + path, {
    method,
    headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });

describe("API keys", () => {
  test("keys are prefixed, high-entropy and only their hash identifies them", async () => {
    const key = generateApiKey();
    expect(isApiKey(key)).toBe(true);
    expect(key).toMatch(/^mitos_[A-Za-z0-9_-]{43}$/);
    expect(generateApiKey()).not.toBe(key);
    expect(await hashApiKey(key)).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashApiKey(key)).toBe(await hashApiKey(key));
    expect(keyStart(key)).toBe(key.slice(0, 10));
    expect(isApiKey("mitos_short")).toBe(false);
  });

  test("keys are read from a bearer or X-API-Key header", () => {
    expect(requestKey(new Headers({ Authorization: "Bearer abc" }))).toBe("abc");
    expect(requestKey(new Headers({ authorization: "bearer  abc " }))).toBe("abc");
    expect(requestKey(new Headers({ "X-API-Key": "abc" }))).toBe("abc");
    expect(requestKey(new Headers({ Authorization: "Basic abc" }))).toBeUndefined();
    expect(requestKey(new Headers())).toBeUndefined();
  });

  test("owners create, list and revoke keys; the hash never leaves the backend", async () => {
    const { db, ctx, signOut } = await signedInUser();
    const { id, key } = await createKey(ctx, "  Codex  ");
    const listed = await apiKeys.list._handler(ctx, {});
    expect(listed).toEqual([{ id, name: "Codex", start: keyStart(key), scopes: ["jobs:read", "jobs:write"], createdAt: expect.any(Number), lastUsedAt: undefined }]);
    expect(JSON.stringify(listed)).not.toContain(await hashApiKey(key));
    await expect(apiKeys.store._handler(ctx, { name: " ", scopes: ["jobs:write"], hash: "h", start: "s" })).rejects.toThrow("Name the key");
    await expect(apiKeys.store._handler(ctx, { name: "x", scopes: [], hash: "h", start: "s" })).rejects.toThrow("permission");

    const other = await db.insert("users", { name: "Eve", email: "", tokenIdentifier: "clerk|eve", createdAt: 1 });
    const eve = backend(db, () => ({ tokenIdentifier: "clerk|eve" }));
    expect(await apiKeys.list._handler(eve, {})).toEqual([]);
    await expect(apiKeys.revoke._handler(eve, { id })).rejects.toThrow("no longer exists");
    expect(other).toBeTruthy();

    await apiKeys.revoke._handler(ctx, { id });
    expect(await apiKeys.list._handler(ctx, {})).toEqual([]);
    signOut();
    await expect(createKey(ctx)).rejects.toThrow("Sign in");
  });

  test("a user can keep at most 20 keys", async () => {
    const { ctx } = await signedInUser();
    for (let index = 0; index < apiKeys.maxKeys; index++) await createKey(ctx, `Key ${index}`);
    await expect(createKey(ctx)).rejects.toThrow("Revoke a key first");
  });

  test("authentication checks the key, its scope and the per-minute limit", async () => {
    const { db, ctx, userId } = await signedInUser();
    const { id, key } = await createKey(ctx, "Writer", ["jobs:write"]);
    const hash = await hashApiKey(key);
    expect(await apiKeys.authenticate._handler(ctx, { hash: await hashApiKey(generateApiKey()) })).toMatchObject({ ok: false, status: 401 });
    expect(await apiKeys.authenticate._handler(ctx, { hash, scope: "jobs:read" })).toMatchObject({ ok: false, status: 403 });
    expect(await apiKeys.authenticate._handler(ctx, { hash, scope: "jobs:write" })).toMatchObject({ ok: true, userId, keyId: id });
    expect(db.tables.api_keys[0].lastUsedAt).toBeNumber();
    for (let count = 1; count < apiKeys.requestsPerMinute; count++) await apiKeys.authenticate._handler(ctx, { hash });
    const limited = await apiKeys.authenticate._handler(ctx, { hash });
    expect(limited).toMatchObject({ ok: false, status: 429 });
    expect(limited.retryAfter).toBeWithin(1, 61);
    db.tables.api_keys[0].windowStart -= 60_000;
    expect(await apiKeys.authenticate._handler(ctx, { hash })).toMatchObject({ ok: true });
  });
});

describe("job input", () => {
  test("accepts a minimal job and fills defaults", () => {
    expect(parseJobInput({ title: " Engineer ", companyName: "Acme" })).toEqual({
      ok: true,
      value: { title: "Engineer", companyName: "Acme", status: "saved" },
    });
  });

  test("normalizes known fields and rejects mistakes a bot can fix", () => {
    const parsed = parseJobInput({
      title: "Engineer", companyName: "Acme", companyWebsite: "Stripe.com", url: "https://jobs.example.com/1",
      remoteType: "On-site", status: "Applied", tags: ["a", " a ", "b"], notes: "Long description",
    });
    expect(parsed).toMatchObject({ ok: true, value: { companyWebsite: "https://stripe.com/", remoteType: "onsite", status: "applied", tags: ["a", "b"] } });
    expect(parseJobInput({ title: "x" })).toEqual({ ok: false, message: "companyName is required." });
    expect(parseJobInput({ title: "x", companyName: "y", company: "y" }).message).toContain("Unknown field company");
    expect(parseJobInput({ title: "x", companyName: "y", status: "done" }).message).toContain("status must be one of saved");
    expect(parseJobInput({ title: "x", companyName: "y", url: "javascript:alert(1)" }).message).toContain("http or https");
    expect(parseJobInput({ title: "x", companyName: "y", remoteType: "sometimes" }).message).toContain("remoteType");
    expect(parseJobInput({ title: "x", companyName: "y", companyWebsite: "not a site" }).message).toContain("companyWebsite");
    expect(parseJobInput({ title: "x".repeat(201), companyName: "y" }).message).toContain("at most 200");
    expect(parseJobInput([]).message).toBe("Send a JSON object.");
  });

  test("imports need a link or text; lists take a stage and a bounded limit", () => {
    expect(parseImportInput({}).message).toBe("Send url, text or both.");
    expect(parseImportInput({ url: "https://www.linkedin.com/jobs/view/1" })).toMatchObject({ ok: true, value: { status: "saved" } });
    expect(parseListQuery(new URLSearchParams("status=interview&limit=5"))).toEqual({ ok: true, value: { status: "interview", limit: 5, fields: "full" } });
    expect(parseListQuery(new URLSearchParams(""))).toEqual({ ok: true, value: { status: undefined, limit: 50, fields: "full" } });
    expect(parseListQuery(new URLSearchParams("q=+react+&fields=summary"))).toEqual({ ok: true, value: { status: undefined, limit: 50, q: "react", fields: "summary" } });
    expect(parseListQuery(new URLSearchParams("limit=500")).ok).toBe(false);
    expect(parseListQuery(new URLSearchParams("fields=all")).ok).toBe(false);
    expect(sameListing("https://www.example.com/jobs/1/#apply", "https://example.com/jobs/1")).toBe(true);
    expect(sameListing("https://example.com/jobs/1", "https://example.com/jobs/2")).toBe(false);
  });

  test("searches match every word in the role, company, location or tags", () => {
    const job = { title: "Senior React developer", companyName: "Next Gital", location: "Oujda, Morocco", tags: ["frontend"] };
    expect(matchesSearch(job, "react OUJDA")).toBe(true);
    expect(matchesSearch(job, "frontend gital")).toBe(true);
    expect(matchesSearch(job, "react casablanca")).toBe(false);
  });

  test("updates change only the fields sent, clear with null and append notes", () => {
    expect(parseJobUpdate({ status: "Interview" })).toEqual({ ok: true, value: { status: "interview" } });
    expect(parseJobUpdate({ location: null, salary: "", remoteType: "On-site", tags: null })).toEqual({
      ok: true,
      value: { location: null, salary: null, remoteType: "onsite", tags: [] },
    });
    expect(parseJobUpdate({ url: "https://www.linkedin.com/jobs/view/42/?trk=x" }).value.url).toBe("https://www.linkedin.com/jobs/view/42/");
    expect(parseJobUpdate({ appendNotes: " Call on Monday " }).value).toEqual({ appendNotes: "Call on Monday" });
    expect(parseJobUpdate({}).message).toContain("at least one field");
    expect(parseJobUpdate({ title: "" }).message).toBe("title is required.");
    expect(parseJobUpdate({ status: null }).message).toContain("can't be cleared");
    expect(parseJobUpdate({ notes: "a", appendNotes: "b" }).message).toContain("not both");
    expect(parseJobUpdate({ stage: "applied" }).message).toContain("Unknown field stage");
  });
});

describe("listing links", () => {
  const linkedIn = "https://www.linkedin.com/jobs/view/4504549037/";

  test("tracking parameters, trailing slashes and LinkedIn link shapes collapse to one listing", () => {
    for (const variant of [
      "https://www.linkedin.com/jobs/view/4504549037/?trackingId=abc%3D%3D&refId=xyz&trk=public_jobs",
      "https://www.linkedin.com/jobs/view/4504549037",
      "https://ma.linkedin.com/jobs/view/responsable-de-projet-it-4504549037?position=1&pageNum=0",
      "https://www.linkedin.com/jobs/search/?currentJobId=4504549037&keywords=it",
    ]) {
      expect(cleanListingUrl(variant)).toBe(linkedIn);
      expect(sameListing(variant, linkedIn)).toBe(true);
    }
    expect(cleanListingUrl("https://Careers.Acme.com/jobs/9/?utm_source=bot&gh_jid=12&ref=x#apply")).toBe("https://careers.acme.com/jobs/9/?gh_jid=12");
    expect(sameListing("https://careers.acme.com/jobs/9?b=2&a=1&utm_medium=x", "https://www.careers.acme.com/jobs/9/?a=1&b=2")).toBe(true);
  });

  test("links that pick a different job stay different", () => {
    expect(sameListing("https://careers.acme.com/jobs?gh_jid=1", "https://careers.acme.com/jobs?gh_jid=2")).toBe(false);
    expect(sameListing("https://www.linkedin.com/jobs/view/1/", "https://www.linkedin.com/jobs/view/2/")).toBe(false);
    expect(listingKey("https://jobs.acme.com/42?id=7")).not.toBe(listingKey("https://jobs.acme.com/42"));
  });
});

describe("agent HTTP API", () => {
  test("rejects requests without a valid key", async () => {
    const { ctx } = await signedInUser();
    const missing = await agentApi.list._handler(ctx, request("/api/v1/jobs"));
    expect(missing.status).toBe(401);
    expect(missing.headers.get("WWW-Authenticate")).toContain("Bearer");
    expect((await missing.json()).error.code).toBe("unauthorized");
    const unknown = await agentApi.list._handler(ctx, request("/api/v1/jobs", { key: generateApiKey() }));
    expect(unknown.status).toBe(401);
  });

  test("a key creates a job once, lists it and reports its identity", async () => {
    const { db, ctx, userId } = await signedInUser();
    const { key } = await createKey(ctx);
    const body = { title: "Platform engineer", companyName: "Acme", url: "https://jobs.acme.com/42", status: "applied" };

    const created = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body }));
    expect(created.status).toBe(201);
    const first = await created.json();
    expect(first).toMatchObject({ created: true, job: { title: "Platform engineer", status: "applied", url: "https://jobs.acme.com/42" } });
    expect(db.tables.jobs[0]).toMatchObject({ userId, title: "Platform engineer", status: "applied", tags: [] });

    const retried = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: { ...body, url: "https://www.jobs.acme.com/42/" } }));
    expect(retried.status).toBe(200);
    expect(await retried.json()).toMatchObject({ created: false, job: { id: first.job.id } });
    expect(db.tables.jobs).toHaveLength(1);

    // A tracked link is stored clean, and a row saved before links were cleaned still counts as the same listing.
    const tracked = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: { title: "SRE", companyName: "Acme", url: "https://jobs.acme.com/43?utm_source=bot&trk=feed" } }));
    expect((await tracked.json()).job.url).toBe("https://jobs.acme.com/43");
    db.tables.jobs.at(-1).url = "https://www.linkedin.com/jobs/view/77/?trackingId=old";
    const old = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: { title: "SRE", companyName: "Acme", url: "https://ma.linkedin.com/jobs/view/sre-77?refId=new" } }));
    expect(old.status).toBe(200);
    db.tables.jobs.pop();

    const listed = await (await agentApi.list._handler(ctx, request("/api/v1/jobs?status=applied", { key }))).json();
    expect(listed.jobs.map((job) => job.id)).toEqual([first.job.id]);
    expect(await (await agentApi.list._handler(ctx, request("/api/v1/jobs?status=offer", { key }))).json()).toEqual({ jobs: [] });

    expect(await (await agentApi.me._handler(ctx, request("/api/v1/me", { key }))).json()).toEqual({
      key: { name: "Grok bot", scopes: ["jobs:read", "jobs:write"] },
    });
  });

  test("invalid bodies and missing scopes get clear JSON errors", async () => {
    const { ctx } = await signedInUser();
    const { key } = await createKey(ctx, "Writer", ["jobs:write"]);
    const notJson = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: "{" }));
    expect(notJson.status).toBe(400);
    const invalid = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: { title: "x" } }));
    expect(await invalid.json()).toEqual({ error: { code: "invalid_request", message: "companyName is required." } });
    const huge = await agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body: { title: "x", companyName: "y", notes: "z".repeat(70_000) } }));
    expect(huge.status).toBe(413);
    const readOnly = await agentApi.list._handler(ctx, request("/api/v1/jobs", { key }));
    expect(readOnly.status).toBe(403);
    const options = await agentApi.options._handler(ctx, request("/api/v1/jobs", { method: "OPTIONS" }));
    expect(options.status).toBe(204);
    expect(options.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
  });

  test("lists search and leave notes out of summaries; one job reads and updates by id", async () => {
    const { db, ctx } = await signedInUser();
    const { key } = await createKey(ctx);
    const { key: writeOnly } = await createKey(ctx, "Writer", ["jobs:write"]);
    const post = (body) => agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body }));
    const react = (await (await post({ title: "React developer", companyName: "Next Gital", location: "Oujda", notes: "Long description" })).json()).job;
    await post({ title: "Go engineer", companyName: "Globex", location: "Casablanca" });

    const found = await (await agentApi.list._handler(ctx, request("/api/v1/jobs?q=react%20oujda&fields=summary", { key }))).json();
    expect(found.jobs.map((job) => job.id)).toEqual([react.id]);
    expect(found.jobs[0].notes).toBeUndefined();
    expect((await (await agentApi.list._handler(ctx, request("/api/v1/jobs", { key }))).json()).jobs).toHaveLength(2);

    const one = await agentApi.getOne._handler(ctx, request("/api/v1/jobs/" + react.id, { key }));
    expect(await one.json()).toMatchObject({ job: { id: react.id, notes: "Long description" } });
    expect((await agentApi.getOne._handler(ctx, request("/api/v1/jobs/" + react.id, { key: writeOnly }))).status).toBe(403);
    const missing = await agentApi.getOne._handler(ctx, request("/api/v1/jobs/jobs:999", { key }));
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("not_found");

    const patch = (id, body, apiKey = key) => agentApi.update._handler(ctx, request("/api/v1/jobs/" + id, { key: apiKey, method: "PATCH", body }));
    const moved = await patch(react.id, { status: "interview", appendNotes: "Recruiter call on Monday", location: null }, writeOnly);
    expect(moved.status).toBe(200);
    expect(await moved.json()).toMatchObject({ job: { status: "interview", notes: "Long description\n\nRecruiter call on Monday" } });
    expect(db.tables.jobs[0].location).toBeUndefined();
    expect((await patch(react.id, { status: "done" })).status).toBe(400);
    expect((await patch(react.id, { appendNotes: "x".repeat(16_000) })).status).toBe(400);

    // Another user's job is invisible.
    const eveId = await db.insert("users", { name: "Eve", email: "", tokenIdentifier: "clerk|eve", createdAt: 1 });
    const evesJob = await db.insert("jobs", { userId: eveId, title: "Secret", companyName: "Eve Corp", status: "saved", createdAt: 1, updatedAt: 1 });
    expect((await agentApi.getOne._handler(ctx, request("/api/v1/jobs/" + evesJob, { key }))).status).toBe(404);
    expect((await patch(evesJob, { status: "archived" })).status).toBe(404);
    expect(db.tables.jobs.find((job) => job._id === evesJob).status).toBe("saved");
  });

  test("a revoked key stops working at once", async () => {
    const { ctx } = await signedInUser();
    const { id, key } = await createKey(ctx);
    expect((await agentApi.me._handler(ctx, request("/api/v1/me", { key }))).status).toBe(200);
    await apiKeys.revoke._handler(ctx, { id });
    expect((await agentApi.me._handler(ctx, request("/api/v1/me", { key }))).status).toBe(401);
  });
});

describe("agent import route", () => {
  const imported = {
    title: "Data engineer", companyName: "Globex", location: "Remote, EU", salary: "", remoteType: "Remote",
    description: "Build pipelines.", url: "https://www.linkedin.com/jobs/view/123", enrichment: "unused",
  };

  test("imports a listing, saves it once and reports partial or failed reads", async () => {
    const { db, ctx } = await signedInUser();
    const { key } = await createKey(ctx);
    const calls = [];
    let next = { ok: true, job: imported };
    ctx.runAction = async (reference, args) => {
      calls.push([getFunctionName(reference), args]);
      return next;
    };
    const send = (body) => agentApi.importFromListing._handler(ctx, request("/api/v1/jobs/import", { key, method: "POST", body }));

    const saved = await send({ url: "https://www.linkedin.com/jobs/view/123?trk=bot", status: "applied" });
    expect(saved.status).toBe(201);
    expect(await saved.json()).toMatchObject({
      created: true,
      job: { title: "Data engineer", companyName: "Globex", remoteType: "remote", notes: "Build pipelines.", status: "applied", url: imported.url + "/" },
    });
    expect(calls[0][0]).toBe("jobImport:importForUser");

    const again = await send({ url: "https://www.linkedin.com/jobs/view/123" });
    expect(again.status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(db.tables.jobs).toHaveLength(1);

    next = { ok: true, job: { ...imported, title: "", url: "https://example.com/careers/9" } };
    const partial = await send({ url: "https://example.com/careers/9" });
    expect(partial.status).toBe(422);
    expect(await partial.json()).toMatchObject({ error: { code: "incomplete_import", details: { imported: { companyName: "Globex" } } } });

    next = { ok: false, message: "Could not read this listing. Paste its job description instead." };
    const failed = await send({ text: "Some posting" });
    expect(await failed.json()).toEqual({ error: { code: "import_failed", message: next.message } });

    next = { ok: false, message: "This site blocks automated reading.", problem: "blocked" };
    const blocked = await send({ url: "https://hiring.cafe/job/1" });
    expect(await blocked.json()).toEqual({ error: { code: "import_failed", message: next.message, details: { problem: "blocked" } } });
    expect(db.tables.jobs).toHaveLength(1);
  });
});
