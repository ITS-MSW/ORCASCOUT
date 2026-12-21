// HTTP API for the user's own agents and bots, authenticated with personal API keys.
// Routes are registered in http.ts. See specs/agent-api.md.

import { v, type Infer } from "convex/values";
import { httpAction, internalMutation, internalQuery, type ActionCtx, type DatabaseReader } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { insertJob, ownsResume } from "./jobs";
import { hashApiKey, isApiKey, requestKey, type Scope } from "../agent-api/keys";
import { failure, json, pathId, preflight, readJson } from "../agent-api/http";
import {
  limits,
  matchesSearch,
  parseImportInput,
  parseJobInput,
  parseJobUpdate,
  parseListQuery,
  sameListing,
  type JobInput,
} from "../agent-api/job-input";
import { arrangementKey } from "../job-stages";

const publicJob = v.object({
  id: v.id("jobs"),
  title: v.string(),
  companyName: v.string(),
  companyWebsite: v.optional(v.string()),
  url: v.optional(v.string()),
  status: v.string(),
  location: v.optional(v.string()),
  salary: v.optional(v.string()),
  remoteType: v.optional(v.string()),
  notes: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  resumeId: v.optional(v.id("cv_versions")),
  createdAt: v.number(),
  updatedAt: v.number(),
});
type PublicJob = Infer<typeof publicJob>;

const jobFields = v.object({
  title: v.string(),
  companyName: v.string(),
  companyWebsite: v.optional(v.string()),
  url: v.optional(v.string()),
  location: v.optional(v.string()),
  salary: v.optional(v.string()),
  remoteType: v.optional(v.string()),
  notes: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
  status: v.string(),
  resumeId: v.optional(v.string()),
});

const toPublic = (job: Doc<"jobs">): PublicJob => ({
  id: job._id,
  title: job.title,
  companyName: job.companyName,
  companyWebsite: job.companyWebsite,
  url: job.url,
  status: job.status,
  location: job.location,
  salary: job.salary,
  remoteType: job.remoteType,
  notes: job.notes,
  tags: job.tags,
  resumeId: job.cvVersionId,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
});

export const listJobs = internalQuery({
  args: {
    userId: v.id("users"),
    status: v.optional(v.string()),
    limit: v.number(),
    q: v.optional(v.string()),
    fields: v.optional(v.union(v.literal("summary"), v.literal("full"))),
  },
  returns: v.array(publicJob),
  handler: async (ctx, { userId, status, limit, q, fields }) => {
    const query = status
      ? ctx.db.query("jobs").withIndex("by_user_status", (q) => q.eq("userId", userId).eq("status", status)).order("desc")
      : ctx.db.query("jobs").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc");
    let rows: Doc<"jobs">[];
    if (q) {
      rows = [];
      for await (const job of query) {
        if (matchesSearch(job, q)) rows.push(job);
        if (rows.length >= limit) break;
      }
    } else rows = await query.take(limit);
    // Summaries leave out the notes, which hold most of a job's size.
    return rows.map((job) => (fields === "summary" ? { ...toPublic(job), notes: undefined } : toPublic(job)));
  },
});

export const getJob = internalQuery({
  args: { userId: v.id("users"), id: v.string() },
  returns: v.union(publicJob, v.null()),
  handler: async (ctx, { userId, id }) => {
    const jobId = ctx.db.normalizeId("jobs", id);
    const job = jobId && (await ctx.db.get("jobs", jobId));
    return job && job.userId === userId ? toPublic(job) : null;
  },
});

const nullable = <T extends Parameters<typeof v.union>[0]>(value: T) => v.optional(v.union(value, v.null()));

/** The user's resume with this id, for a job that names it as the one sent. */
async function usersResume(db: DatabaseReader, userId: Id<"users">, id: string) {
  const resumeId = db.normalizeId("cv_versions", id);
  return resumeId && (await ownsResume(db, userId, resumeId)) ? resumeId : null;
}
const noResume = (id: string) => `No resume with id ${id} is in this library. List resumes to find its id.`;

export const updateJob = internalMutation({
  args: {
    userId: v.id("users"),
    id: v.string(),
    changes: v.object({
      title: v.optional(v.string()),
      companyName: v.optional(v.string()),
      companyWebsite: nullable(v.string()),
      url: nullable(v.string()),
      location: nullable(v.string()),
      salary: nullable(v.string()),
      remoteType: nullable(v.string()),
      notes: nullable(v.string()),
      appendNotes: v.optional(v.string()),
      tags: v.optional(v.array(v.string())),
      status: v.optional(v.string()),
      resumeId: nullable(v.string()),
    }),
  },
  returns: v.union(
    v.object({ ok: v.literal(true), job: publicJob }),
    v.object({ ok: v.literal(false), status: v.number(), message: v.string() }),
  ),
  handler: async (ctx, { userId, id, changes }) => {
    const jobId = ctx.db.normalizeId("jobs", id);
    const job = jobId && (await ctx.db.get("jobs", jobId));
    if (!jobId || !job || job.userId !== userId)
      return { ok: false as const, status: 404, message: "Not found." };
    const { appendNotes, resumeId, ...fields } = changes;
    const patch: Partial<Doc<"jobs">> = { updatedAt: Date.now() };
    for (const [name, value] of Object.entries(fields)) (patch as Record<string, unknown>)[name] = value ?? undefined;
    if (resumeId !== undefined) {
      const cvVersionId = resumeId === null ? undefined : await usersResume(ctx.db, userId, resumeId);
      if (cvVersionId === null) return { ok: false as const, status: 400, message: noResume(resumeId!) };
      patch.cvVersionId = cvVersionId;
    }
    if (appendNotes) {
      const notes = job.notes?.trim() ? job.notes.trimEnd() + "\n\n" + appendNotes : appendNotes;
      if (notes.length > limits.notes)
        return { ok: false as const, status: 400, message: `Notes would be longer than ${limits.notes} characters. Send shorter notes.` };
      patch.notes = notes;
    }
    await ctx.db.patch("jobs", jobId, patch);
    const saved = await ctx.db.get("jobs", jobId);
    if (!saved) throw new Error("The job could not be read back.");
    return { ok: true as const, job: toPublic(saved) };
  },
});

export const findByUrl = internalQuery({
  args: { userId: v.id("users"), url: v.string() },
  returns: v.union(publicJob, v.null()),
  handler: async (ctx, { userId, url }) => {
    for await (const job of ctx.db.query("jobs").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc"))
      if (sameListing(job.url, url)) return toPublic(job);
    return null;
  },
});

/** Save a job unless the same listing is already on the board, so retries stay safe. */
export const createJob = internalMutation({
  args: { userId: v.id("users"), job: jobFields },
  returns: v.union(
    v.object({ ok: v.literal(true), job: publicJob, created: v.boolean() }),
    v.object({ ok: v.literal(false), message: v.string() }),
  ),
  handler: async (ctx, { userId, job: { resumeId, ...job } }) => {
    const cvVersionId = resumeId === undefined ? undefined : await usersResume(ctx.db, userId, resumeId);
    if (cvVersionId === null) return { ok: false as const, message: noResume(resumeId!) };
    if (job.url)
      for await (const existing of ctx.db.query("jobs").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc"))
        if (sameListing(existing.url, job.url)) return { ok: true as const, job: toPublic(existing), created: false };
    const id = await insertJob(ctx, userId, { ...job, cvVersionId });
    const saved = await ctx.db.get("jobs", id);
    if (!saved) throw new Error("The new job could not be read back.");
    return { ok: true as const, job: toPublic(saved), created: true };
  },
});

type Authorized = { userId: Id<"users">; name: string; scopes: string[] };

/** Check the request's key and, when given, one permission. Shared by every agent route. */
export async function authorize(ctx: ActionCtx, request: Request, scope?: Scope): Promise<{ ok: true; key: Authorized } | { ok: false; response: Response }> {
  const key = requestKey(request.headers);
  if (!key || !isApiKey(key))
    return {
      ok: false,
      response: failure(401, "unauthorized", "Send your Mitos API key as Authorization: Bearer mitos_…", {
        "WWW-Authenticate": 'Bearer realm="Mitos"',
      }),
    };
  const result = await ctx.runMutation(internal.apiKeys.authenticate, { hash: await hashApiKey(key), scope });
  if (result.ok) return { ok: true, key: { userId: result.userId, name: result.name, scopes: result.scopes } };
  const response =
    result.status === 401
      ? failure(401, "unauthorized", result.message, { "WWW-Authenticate": 'Bearer realm="Mitos", error="invalid_token"' })
      : result.status === 403
        ? failure(403, "forbidden", result.message)
        : failure(429, "rate_limited", result.message, { "Retry-After": String(result.retryAfter ?? 60) });
  return { ok: false, response };
}

/** Turn unexpected failures into a JSON 500 so clients never see an HTML error page. */
export function route(handler: (ctx: ActionCtx, request: Request) => Promise<Response>) {
  return httpAction(async (ctx, request) => {
    try {
      return await handler(ctx, request);
    } catch (error) {
      console.error("Agent API request failed", error);
      return failure(500, "internal_error", "Something went wrong on our side. Try again.");
    }
  });
}

async function save(ctx: ActionCtx, userId: Id<"users">, job: JobInput) {
  const result = await ctx.runMutation(internal.agentApi.createJob, { userId, job });
  if (!result.ok) return failure(400, "invalid_request", result.message);
  return json({ job: result.job, created: result.created }, result.created ? 201 : 200);
}

export const options = httpAction(async () => preflight());

export const me = route(async (ctx, request) => {
  const auth = await authorize(ctx, request);
  if (!auth.ok) return auth.response;
  return json({ key: { name: auth.key.name, scopes: auth.key.scopes } });
});

export const list = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "jobs:read");
  if (!auth.ok) return auth.response;
  const query = parseListQuery(new URL(request.url).searchParams);
  if (!query.ok) return failure(400, "invalid_request", query.message);
  const jobs = await ctx.runQuery(internal.agentApi.listJobs, { userId: auth.key.userId, ...query.value });
  return json({ jobs });
});

/** The job id from /api/v1/jobs/<id>. */
const jobId = (request: Request) => pathId(request, "/api/v1/jobs/");
const noJob = (id?: string) =>
  failure(404, "not_found", `No job with ${id ? "id " + id : "that id"} is on this board. List jobs to find its id.`);

export const getOne = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "jobs:read");
  if (!auth.ok) return auth.response;
  const id = jobId(request);
  if (!id) return noJob();
  const job = await ctx.runQuery(internal.agentApi.getJob, { userId: auth.key.userId, id });
  return job ? json({ job }) : noJob(id);
});

export const update = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "jobs:write");
  if (!auth.ok) return auth.response;
  const id = jobId(request);
  if (!id) return noJob();
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const changes = parseJobUpdate(body.body);
  if (!changes.ok) return failure(400, "invalid_request", changes.message);
  const result = await ctx.runMutation(internal.agentApi.updateJob, { userId: auth.key.userId, id, changes: changes.value });
  if (result.ok) return json({ job: result.job });
  return result.status === 404 ? noJob(id) : failure(400, "invalid_request", result.message);
});

export const create = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "jobs:write");
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = parseJobInput(body.body);
  if (!input.ok) return failure(400, "invalid_request", input.message);
  return save(ctx, auth.key.userId, input.value);
});

export const importFromListing = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "jobs:write");
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const input = parseImportInput(body.body);
  if (!input.ok) return failure(400, "invalid_request", input.message);
  const { userId } = auth.key;
  if (input.value.url) {
    const existing = await ctx.runQuery(internal.agentApi.findByUrl, { userId, url: input.value.url });
    if (existing) return json({ job: existing, created: false });
  }
  const result = await ctx.runAction(internal.jobImport.importForUser, {
    userId,
    url: input.value.url,
    text: input.value.text,
  });
  if (!result.ok)
    return failure(422, "import_failed", result.message, {}, result.problem ? { problem: result.problem } : undefined);
  const imported = result.job;
  if (!imported.title.trim() || !imported.companyName.trim())
    return failure(
      422,
      "incomplete_import",
      "Mitos couldn't read the role and company from this listing. Send them with POST /api/v1/jobs instead.",
      {},
      { imported: { ...imported, enrichment: undefined } },
    );
  const job = parseJobInput({
    title: imported.title.slice(0, limits.field),
    companyName: imported.companyName.slice(0, limits.field),
    companyWebsite: imported.companyWebsite,
    url: imported.url || input.value.url,
    location: imported.location.slice(0, limits.field),
    salary: imported.salary.slice(0, limits.field),
    remoteType: arrangementKey(imported.remoteType),
    notes: imported.description.slice(0, limits.notes),
    status: input.value.status,
  });
  if (!job.ok) return failure(422, "import_failed", job.message);
  return save(ctx, userId, job.value);
});
