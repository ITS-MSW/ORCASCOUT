import { describe, expect, test } from "bun:test";
import * as agentApi from "./convex/agentApi";
import * as cvs from "./convex/cvs";
import * as jobs from "./convex/jobs";
import { createKey, signedInUser } from "./agent-api/test-backend.js";
import { parseJobInput, parseJobUpdate } from "./agent-api/job-input";

const request = (path, { key, method = "GET", body } = {}) =>
  new Request("https://example.convex.site" + path, {
    method,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function library() {
  const user = await signedInUser();
  const resume = await user.db.insert("cv_versions", { userId: user.userId, name: "Frontend 2026", createdAt: 1 });
  const eveId = await user.db.insert("users", { name: "Eve", email: "", tokenIdentifier: "clerk|eve", createdAt: 1 });
  const evesResume = await user.db.insert("cv_versions", { userId: eveId, name: "Eve's resume", createdAt: 1 });
  return { ...user, resume, evesResume };
}

describe("resume sent for a job", () => {
  test("job input reads a resume id, and null takes it off", () => {
    const job = parseJobInput({ title: "Engineer", companyName: "Acme", resumeId: " cv_versions:1 " });
    expect(job.ok && job.value.resumeId).toBe("cv_versions:1");
    const cleared = parseJobUpdate({ resumeId: null });
    expect(cleared.ok && cleared.value).toEqual({ resumeId: null });
    expect(parseJobUpdate({ resumeId: 42 }).ok).toBe(false);
  });

  test("the app saves, changes and clears the resume on a job, only with the user's own resumes", async () => {
    const { db, ctx, resume, evesResume } = await library();
    const id = await jobs.create._handler(ctx, { title: "Engineer", companyName: "Acme", cvVersionId: resume });
    expect(db.tables.jobs[0].cvVersionId).toBe(resume);
    await expect(jobs.create._handler(ctx, { title: "Spy", companyName: "Eve Corp", cvVersionId: evesResume })).rejects.toThrow();
    expect(db.tables.jobs).toHaveLength(1);

    await jobs.update._handler(ctx, { id, title: "Senior engineer" });
    expect(db.tables.jobs[0].cvVersionId).toBe(resume);
    await expect(jobs.update._handler(ctx, { id, cvVersionId: evesResume })).rejects.toThrow();
    expect(db.tables.jobs[0].cvVersionId).toBe(resume);
    await jobs.update._handler(ctx, { id, cvVersionId: null });
    expect("cvVersionId" in db.tables.jobs[0]).toBe(false);
  });

  test("deleting a resume takes it off the jobs that name it", async () => {
    const { db, ctx, resume } = await library();
    await jobs.create._handler(ctx, { title: "Engineer", companyName: "Acme", cvVersionId: resume });
    await jobs.create._handler(ctx, { title: "Designer", companyName: "Globex" });
    await cvs.deleteCV._handler(ctx, { cvId: resume });
    expect(db.tables.cv_versions.some((row) => row._id === resume)).toBe(false);
    expect(db.tables.jobs.every((job) => job.cvVersionId === undefined)).toBe(true);
    expect(db.tables.jobs).toHaveLength(2);
  });

  test("agents set the resume with jobs:write and see it as resumeId", async () => {
    const { db, ctx, resume, evesResume } = await library();
    const { key } = await createKey(ctx, "Writer", ["jobs:read", "jobs:write"]);
    const post = (body) => agentApi.create._handler(ctx, request("/api/v1/jobs", { key, method: "POST", body }));
    const patch = (id, body) => agentApi.update._handler(ctx, request("/api/v1/jobs/" + id, { key, method: "PATCH", body }));

    const created = await post({ title: "Engineer", companyName: "Acme", resumeId: resume });
    expect(created.status).toBe(201);
    const { job } = await created.json();
    expect(job.resumeId).toBe(resume);

    const refused = await post({ title: "Spy", companyName: "Eve Corp", resumeId: evesResume });
    expect(refused.status).toBe(400);
    expect((await refused.json()).error.message).toContain("List resumes");
    expect((await post({ title: "Typo", companyName: "Acme", resumeId: "nope" })).status).toBe(400);
    expect(db.tables.jobs).toHaveLength(1);

    expect((await patch(job.id, { resumeId: evesResume })).status).toBe(400);
    expect(db.tables.jobs[0].cvVersionId).toBe(resume);
    const cleared = await patch(job.id, { resumeId: null });
    expect((await cleared.json()).job.resumeId).toBeUndefined();
    const set = await patch(job.id, { resumeId: resume });
    expect((await set.json()).job.resumeId).toBe(resume);

    const read = await agentApi.getOne._handler(ctx, request("/api/v1/jobs/" + job.id, { key }));
    expect((await read.json()).job.resumeId).toBe(resume);
  });
});
