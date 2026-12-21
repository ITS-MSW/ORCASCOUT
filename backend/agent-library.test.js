import { describe, expect, test } from "bun:test";
import * as apiKeys from "./convex/apiKeys";
import { agentRoutes, allScopes, backend, createKey, signedInUser } from "./agent-api/test-backend.js";
import { parseResumeInput, parseResumeUpdate, parseResumeUpload } from "./agent-api/resume-input";
import { matchesTemplate, parseTemplateInput, parseTemplateListQuery, parseTemplateUpdate } from "./agent-api/template-input";
import { docx, sniffCvType } from "./cv-formats";

const request = (path, { key, method = "GET", body, type } = {}) =>
  new Request("https://example.convex.site" + path, {
    method,
    headers: {
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      ...(type ? { "Content-Type": type } : body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : typeof body === "string" || body instanceof Uint8Array ? body : JSON.stringify(body),
  });

const pdfBytes = (marker = "resume") => new TextEncoder().encode(`%PDF-1.7\n% ${marker}\n%%EOF\n`);
const base64 = (bytes) => Buffer.from(bytes).toString("base64");

async function library(scopes = allScopes) {
  const account = await signedInUser();
  const { key } = await createKey(account.ctx, "Codex", scopes);
  return { ...account, key, send: agentRoutes(account.ctx) };
}

describe("resume input", () => {
  test("files are recognized by their bytes, not their label", () => {
    expect(sniffCvType(pdfBytes())).toBe("application/pdf");
    expect(sniffCvType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffCvType(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBeUndefined();
    expect(sniffCvType(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), docx)).toBe(docx);
    expect(sniffCvType(new TextEncoder().encode("hello"))).toBeUndefined();
  });

  test("a JSON body needs a name and the file once, as base64 or an uploaded fileId", () => {
    const parsed = parseResumeInput({ name: " Frontend 2026 ", file: { base64: base64(pdfBytes()), filename: "cv.pdf" }, text: "Ada Lovelace" });
    expect(parsed).toMatchObject({ ok: true, value: { name: "Frontend 2026", text: "Ada Lovelace", file: { contentType: "application/pdf" } } });
    expect(parseResumeInput({ name: "x", file: { base64: "data:application/pdf;base64," + base64(pdfBytes()) } }).ok).toBe(true);
    expect(parseResumeInput({ name: "x", fileId: "_storage:1" })).toEqual({ ok: true, value: { name: "x", fileId: "_storage:1", text: undefined } });
    expect(parseResumeInput({ file: { base64: base64(pdfBytes()) } })).toEqual({ ok: false, message: "name is required." });
    expect(parseResumeInput({ name: "x" }).message).toContain("Send the file once");
    expect(parseResumeInput({ name: "x", fileId: "a", file: { base64: "AA" } }).message).toContain("Send the file once");
    expect(parseResumeInput({ name: "x", file: { base64: "%%%" } }).message).toContain("isn't valid base64");
    expect(parseResumeInput({ name: "x", file: { base64: base64(new TextEncoder().encode("plain text")) } }).message).toContain("PDF, PNG");
    expect(parseResumeInput({ name: "x", file: { base64: base64(pdfBytes()), contentType: "image/png" } }).message).toBe(
      "The file is a pdf, not a png. Send it with its real type.",
    );
    expect(parseResumeInput({ name: "x", file: { base64: base64(pdfBytes()), size: 3 } }).message).toContain("Unknown field size");
  });

  test("a raw upload takes its name from the query; updates rename or clear the text", () => {
    const params = new URLSearchParams({ name: "Data 2026", filename: "cv.pdf" });
    expect(parseResumeUpload(pdfBytes(), "application/pdf", params)).toMatchObject({ ok: true, value: { name: "Data 2026" } });
    expect(parseResumeUpload(pdfBytes(), "application/octet-stream", params).ok).toBe(true);
    expect(parseResumeUpload(pdfBytes(), null, new URLSearchParams()).message).toBe("name is required.");
    expect(parseResumeUpload(new Uint8Array(), "application/pdf", params).message).toBe("The file is empty.");
    expect(parseResumeUpdate({ text: null })).toEqual({ ok: true, value: { text: null } });
    expect(parseResumeUpdate({ name: "New", text: "Body" })).toEqual({ ok: true, value: { name: "New", text: "Body" } });
    expect(parseResumeUpdate({}).message).toBe("Send name, text or both.");
    expect(parseResumeUpdate({ name: "" }).message).toBe("name is required.");
  });
});

describe("template input", () => {
  test("templates need a title and body; updates change only what is sent", () => {
    expect(parseTemplateInput({ title: " Follow-up ", body: "Hi [Name]", tags: ["after", "after", " call "] })).toEqual({
      ok: true,
      value: { title: "Follow-up", subject: undefined, body: "Hi [Name]", tags: ["after", "call"] },
    });
    expect(parseTemplateInput({ title: "x" }).message).toBe("body is required.");
    expect(parseTemplateInput({ title: "x", body: "y", sender: "z" }).message).toContain("Unknown field sender");
    expect(parseTemplateUpdate({ subject: null, tags: null })).toEqual({ ok: true, value: { subject: null, tags: [] } });
    expect(parseTemplateUpdate({}).message).toContain("Send at least one field");
    expect(parseTemplateListQuery(new URLSearchParams("q=thanks&tag=a&tag=b&fields=summary"))).toEqual({
      ok: true,
      value: { q: "thanks", tags: ["a", "b"], limit: 50, fields: "summary" },
    });
    expect(parseTemplateListQuery(new URLSearchParams("limit=0")).ok).toBe(false);
  });

  test("search matches every word in the title, subject or body, and any selected tag", () => {
    const template = { title: "Thank you", subject: "After our call", body: "Hi [Name], thanks", tags: ["interview"] };
    expect(matchesTemplate(template, "call thanks")).toBe(true);
    expect(matchesTemplate(template, "call offer")).toBe(false);
    expect(matchesTemplate(template, undefined, ["interview", "cold"])).toBe(true);
    expect(matchesTemplate(template, undefined, ["cold"])).toBe(false);
  });
});

describe("resume routes", () => {
  test("adds a resume from base64 once, lists it and reads its text and download link", async () => {
    const { key, send, db } = await library();
    const body = { name: "Frontend 2026", file: { base64: base64(pdfBytes()), contentType: "application/pdf" }, text: "Ada Lovelace, engineer" };
    const created = await send(request("/api/v1/resumes", { key, method: "POST", body }));
    expect(created.status).toBe(201);
    const { resume } = await created.json();
    expect(resume).toEqual({ id: expect.stringMatching(/^cv_versions:/), name: "Frontend 2026", fileType: "pdf", size: pdfBytes().length, hasText: true, createdAt: expect.any(Number) });
    const [row] = db.tables.cv_versions;
    expect([row.name, row.text, row.fileRef.startsWith("_storage:")]).toEqual(["Frontend 2026", "Ada Lovelace, engineer", true]);

    const again = await send(request("/api/v1/resumes", { key, method: "POST", body: { ...body, name: "Retry" } }));
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ created: false, resume: { id: resume.id, name: "Frontend 2026" } });
    expect(db.tables.cv_versions).toHaveLength(1);
    expect(db.tables._storage).toHaveLength(1);

    const listed = await (await send(request("/api/v1/resumes", { key }))).json();
    expect(listed.resumes).toEqual([resume]);
    const read = await (await send(request(`/api/v1/resumes/${resume.id}`, { key }))).json();
    expect(read.resume).toMatchObject({ text: "Ada Lovelace, engineer", downloadUrl: expect.stringMatching(/^https:\/\/files\.example\//) });
  });

  test("adds a raw file body and a file uploaded to an upload link", async () => {
    const { key, send, ctx, db } = await library();
    const raw = await send(request("/api/v1/resumes?name=Data%202026", { key, method: "POST", body: pdfBytes("raw"), type: "application/pdf" }));
    expect(raw.status).toBe(201);
    expect((await raw.json()).resume.name).toBe("Data 2026");

    const link = await (await send(request("/api/v1/resumes/upload-url", { key, method: "POST" }))).json();
    expect(link).toEqual({ uploadUrl: expect.stringMatching(/^https:\/\/upload\.example\//), expiresInSeconds: 3600 });
    // The agent POSTs the file to the link, which Convex answers with its storageId.
    const fileId = await ctx.storage.store(new Blob([pdfBytes("uploaded")], { type: "application/pdf" }));
    const saved = await send(request("/api/v1/resumes", { key, method: "POST", body: { name: "Backend 2026", fileId } }));
    expect(saved.status).toBe(201);
    expect((await saved.json()).resume).toMatchObject({ name: "Backend 2026", fileType: "pdf" });
    const twice = await send(request("/api/v1/resumes", { key, method: "POST", body: { name: "Backend 2026", fileId } }));
    expect(await twice.json()).toMatchObject({ created: false });
    expect(db.tables.cv_versions).toHaveLength(2);

    const text = await ctx.storage.store(new Blob(["not a resume"], { type: "text/plain" }));
    const refused = await send(request("/api/v1/resumes", { key, method: "POST", body: { name: "Notes", fileId: text } }));
    expect(refused.status).toBe(400);
    expect((await refused.json()).error.message).toContain("The upload was removed.");
    expect(await ctx.storage.get(text)).toBeNull();

    const missing = await send(request("/api/v1/resumes", { key, method: "POST", body: { name: "x", fileId: "_storage:999" } }));
    expect(missing.status).toBe(404);
    const form = await send(request("/api/v1/resumes", { key, method: "POST", body: "x", type: "multipart/form-data; boundary=x" }));
    expect(form.status).toBe(415);
  });

  test("a file held by another account can't be claimed, read or renamed", async () => {
    const { key, send, db } = await library();
    const { resume } = await (await send(request("/api/v1/resumes?name=Eve's", { key, method: "POST", body: pdfBytes("eve"), type: "application/pdf" }))).json();
    // Hand the version and its file to another account.
    db.tables.cv_versions[0].userId = await db.insert("users", { name: "Eve", email: "", tokenIdentifier: "clerk|eve", createdAt: 1 });
    const evesFile = db.tables.cv_versions[0].fileRef;
    const claim = await send(request("/api/v1/resumes", { key, method: "POST", body: { name: "Stolen", fileId: evesFile } }));
    expect(claim.status).toBe(404);
    expect((await send(request(`/api/v1/resumes/${resume.id}`, { key }))).status).toBe(404);
    expect((await send(request(`/api/v1/resumes/${resume.id}`, { key, method: "PATCH", body: { name: "x" } }))).status).toBe(404);
    expect((await (await send(request("/api/v1/resumes", { key }))).json()).resumes).toEqual([]);
  });

  test("renames a resume and replaces or clears its text", async () => {
    const { key, send, db } = await library();
    const { resume } = await (await send(request("/api/v1/resumes?name=Old", { key, method: "POST", body: pdfBytes(), type: "application/pdf" }))).json();
    expect(resume.hasText).toBe(false);
    const renamed = await send(request(`/api/v1/resumes/${resume.id}`, { key, method: "PATCH", body: { name: "New", text: "Plain text" } }));
    expect(await renamed.json()).toMatchObject({ resume: { name: "New", hasText: true } });
    await send(request(`/api/v1/resumes/${resume.id}`, { key, method: "PATCH", body: { text: null } }));
    expect(db.tables.cv_versions[0].text).toBeUndefined();
    const bad = await send(request(`/api/v1/resumes/${resume.id}`, { key, method: "PATCH", body: { fileRef: "x" } }));
    expect(bad.status).toBe(400);
  });

  test("resume routes need resume permissions", async () => {
    const { key, send } = await library(["jobs:read", "jobs:write"]);
    const listed = await send(request("/api/v1/resumes", { key }));
    expect(listed.status).toBe(403);
    expect((await listed.json()).error.message).toBe(
      "This key doesn't have the resumes:read permission. Turn it on for this key in Mitos under Settings, API keys.",
    );
    expect((await send(request("/api/v1/resumes/upload-url", { key, method: "POST" }))).status).toBe(403);
  });
});

describe("template routes", () => {
  test("creates a template once, searches it, reads it and edits it", async () => {
    const { key, send, db } = await library();
    const body = { title: "Follow-up", subject: "After our call", body: "Hi [Name], thank you for your time.", tags: ["interview"] };
    const created = await send(request("/api/v1/templates", { key, method: "POST", body }));
    expect(created.status).toBe(201);
    const { template } = await created.json();
    expect(template).toEqual({ id: expect.stringMatching(/^email_templates:/), ...body, createdAt: expect.any(Number) });
    expect((await send(request("/api/v1/templates", { key, method: "POST", body }))).status).toBe(200);
    expect(db.tables.email_templates).toHaveLength(1);

    const summary = await (await send(request("/api/v1/templates?q=thank%20call&tag=interview&fields=summary", { key }))).json();
    expect(summary.templates).toEqual([{ ...template, body: undefined }].map((row) => JSON.parse(JSON.stringify(row))));
    expect((await (await send(request("/api/v1/templates?q=offer", { key }))).json()).templates).toEqual([]);
    expect((await (await send(request(`/api/v1/templates/${template.id}`, { key }))).json()).template.body).toBe(body.body);

    const edited = await send(request(`/api/v1/templates/${template.id}`, { key, method: "PATCH", body: { subject: null, tags: ["follow-up"] } }));
    expect(await edited.json()).toMatchObject({ template: { title: "Follow-up", tags: ["follow-up"] } });
    expect(db.tables.email_templates[0].subject).toBeUndefined();
    expect((await send(request("/api/v1/templates/email_templates:999", { key }))).status).toBe(404);
  });

  test("template routes need template permissions", async () => {
    const { key, send } = await library(["jobs:write", "resumes:read"]);
    expect((await send(request("/api/v1/templates", { key }))).status).toBe(403);
    expect((await send(request("/api/v1/templates", { key, method: "POST", body: { title: "x", body: "y" } }))).status).toBe(403);
  });
});

describe("key permissions", () => {
  test("owners change a key's permissions and the next request uses them", async () => {
    const { ctx, db, key, send } = await library(["jobs:write"]);
    const id = db.tables.api_keys[0]._id;
    expect((await send(request("/api/v1/templates", { key }))).status).toBe(403);
    await apiKeys.setScopes._handler(ctx, { id, scopes: ["jobs:write", "templates:read", "templates:read"] });
    expect(db.tables.api_keys[0].scopes).toEqual(["jobs:write", "templates:read"]);
    expect((await send(request("/api/v1/templates", { key }))).status).toBe(200);
    await expect(apiKeys.setScopes._handler(ctx, { id, scopes: [] })).rejects.toThrow("permission");
    const eve = backend(db, () => ({ tokenIdentifier: "clerk|eve" }));
    await db.insert("users", { name: "Eve", email: "", tokenIdentifier: "clerk|eve", createdAt: 1 });
    await expect(apiKeys.setScopes._handler(eve, { id, scopes: ["jobs:write"] })).rejects.toThrow("no longer exists");
  });
});
