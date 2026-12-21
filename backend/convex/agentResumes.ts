// Resume routes of the agent HTTP API: list, read, add and rename resume versions
// (the cv_versions shown in the Resume library). Registered in http.ts. See specs/agent-api.md.

import { v, type Infer } from "convex/values";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { authorize, route } from "./agentApi";
import { cvExtension, cvMaxBytes } from "../cv-formats";
import { failure, json, pathId, readJson } from "../agent-api/http";
import {
  parseResumeInput,
  parseResumeUpdate,
  parseResumeUpload,
  parseStoredFile,
  resumeLimits,
  type ResumeInput,
} from "../agent-api/resume-input";

const resumeFields = {
  id: v.id("cv_versions"),
  name: v.string(),
  fileType: v.optional(v.string()),
  size: v.optional(v.number()),
  hasText: v.boolean(),
  createdAt: v.number(),
};
const publicResume = v.object(resumeFields);
const resumeDetails = v.object({ ...resumeFields, text: v.optional(v.string()), downloadUrl: v.optional(v.string()) });
type PublicResume = Infer<typeof publicResume>;

const storageId = (ctx: Pick<QueryCtx, "db">, cv: Doc<"cv_versions">) =>
  (cv.fileRef && ctx.db.system.normalizeId("_storage", cv.fileRef)) || undefined;

async function toPublic(ctx: Pick<QueryCtx, "db">, cv: Doc<"cv_versions">): Promise<PublicResume> {
  const fileId = storageId(ctx, cv);
  const file = fileId ? await ctx.db.system.get("_storage", fileId) : null;
  return {
    id: cv._id,
    name: cv.name,
    fileType: file?.contentType ? cvExtension(file.contentType) : undefined,
    size: file?.size,
    hasText: Boolean(cv.text?.trim()),
    createdAt: cv.createdAt,
  };
}

const versions = (ctx: Pick<QueryCtx, "db">, userId: Id<"users">) =>
  ctx.db.query("cv_versions").withIndex("by_user", (q) => q.eq("userId", userId)).order("desc");

async function owned(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, id: string) {
  const cvId = ctx.db.normalizeId("cv_versions", id);
  const cv = cvId && (await ctx.db.get("cv_versions", cvId));
  return cv && cv.userId === userId ? cv : null;
}

export const listResumes = internalQuery({
  args: { userId: v.id("users"), limit: v.number() },
  returns: v.array(publicResume),
  handler: async (ctx, { userId, limit }) =>
    Promise.all((await versions(ctx, userId).take(limit)).map((cv) => toPublic(ctx, cv))),
});

export const getResume = internalQuery({
  args: { userId: v.id("users"), id: v.string() },
  returns: v.union(resumeDetails, v.null()),
  handler: async (ctx, { userId, id }) => {
    const cv = await owned(ctx, userId, id);
    if (!cv) return null;
    const fileId = storageId(ctx, cv);
    const downloadUrl = (fileId && (await ctx.storage.getUrl(fileId))) || undefined;
    return { ...(await toPublic(ctx, cv)), text: cv.text?.trim() ? cv.text : undefined, downloadUrl };
  },
});

/** Who already holds an uploaded file: nobody, this user (and as which resume) or someone else. */
export const fileClaim = internalQuery({
  args: { userId: v.id("users"), fileId: v.string() },
  returns: v.union(
    v.object({ state: v.literal("missing") }),
    v.object({ state: v.literal("taken") }),
    v.object({ state: v.literal("free"), fileId: v.id("_storage") }),
    v.object({ state: v.literal("mine"), resume: publicResume }),
  ),
  handler: async (ctx, { userId, fileId }) => {
    const id = ctx.db.system.normalizeId("_storage", fileId);
    if (!id || !(await ctx.db.system.get("_storage", id))) return { state: "missing" as const };
    const holders = await ctx.db.query("cv_versions").withIndex("by_fileRef_userId", (q) => q.eq("fileRef", id)).take(10);
    if (holders.some((cv) => cv.userId !== userId)) return { state: "taken" as const };
    return holders[0] ? { state: "mine" as const, resume: await toPublic(ctx, holders[0]) } : { state: "free" as const, fileId: id };
  },
});

/**
 * Save a stored file as a resume version. When the user already has a version with the same
 * file contents, that version is returned and the new copy is deleted, so retries stay safe.
 */
export const saveResume = internalMutation({
  args: { userId: v.id("users"), fileId: v.id("_storage"), name: v.string(), text: v.optional(v.string()) },
  returns: v.union(
    v.object({ ok: v.literal(true), resume: publicResume, created: v.boolean() }),
    v.object({ ok: v.literal(false), message: v.string() }),
  ),
  handler: async (ctx, { userId, fileId, name, text }) => {
    const file = await ctx.db.system.get("_storage", fileId);
    if (!file || !file.size || file.size > cvMaxBytes) return { ok: false as const, message: "The uploaded file is missing or too large." };
    const holders = await ctx.db.query("cv_versions").withIndex("by_fileRef_userId", (q) => q.eq("fileRef", fileId)).take(10);
    if (holders.some((cv) => cv.userId !== userId)) return { ok: false as const, message: "This file isn't available." };
    if (holders[0]) return { ok: true as const, resume: await toPublic(ctx, holders[0]), created: false };
    for await (const cv of versions(ctx, userId)) {
      const other = storageId(ctx, cv);
      const existing = other && (await ctx.db.system.get("_storage", other));
      if (existing && existing.sha256 === file.sha256 && existing.size === file.size) {
        await ctx.storage.delete(fileId);
        return { ok: true as const, resume: await toPublic(ctx, cv), created: false };
      }
    }
    const id = await ctx.db.insert("cv_versions", { userId, name, fileRef: fileId, text, createdAt: Date.now() });
    const saved = await ctx.db.get("cv_versions", id);
    if (!saved) throw new Error("The new resume could not be read back.");
    return { ok: true as const, resume: await toPublic(ctx, saved), created: true };
  },
});

export const updateResume = internalMutation({
  args: {
    userId: v.id("users"),
    id: v.string(),
    changes: v.object({ name: v.optional(v.string()), text: v.optional(v.union(v.string(), v.null())) }),
  },
  returns: v.union(publicResume, v.null()),
  handler: async (ctx, { userId, id, changes }) => {
    const cv = await owned(ctx, userId, id);
    if (!cv) return null;
    const patch: Partial<Doc<"cv_versions">> = {};
    if (changes.name !== undefined) patch.name = changes.name;
    if (changes.text !== undefined) patch.text = changes.text ?? undefined;
    await ctx.db.patch("cv_versions", cv._id, patch);
    const saved = await ctx.db.get("cv_versions", cv._id);
    if (!saved) throw new Error("The resume could not be read back.");
    return await toPublic(ctx, saved);
  },
});

const resumeId = (request: Request) => pathId(request, "/api/v1/resumes/");
const noResume = (id?: string) =>
  failure(404, "not_found", `No resume with ${id ? "id " + id : "that id"} is in this library. List resumes to find its id.`);

export const list = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "resumes:read");
  if (!auth.ok) return auth.response;
  const raw = new URL(request.url).searchParams.get("limit");
  const limit = raw === null || raw === "" ? resumeLimits.listMax : Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > resumeLimits.listMax)
    return failure(400, "invalid_request", `limit must be a whole number from 1 to ${resumeLimits.listMax}.`);
  return json({ resumes: await ctx.runQuery(internal.agentResumes.listResumes, { userId: auth.key.userId, limit }) });
});

export const getOne = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "resumes:read");
  if (!auth.ok) return auth.response;
  const id = resumeId(request);
  if (!id) return noResume();
  const resume = await ctx.runQuery(internal.agentResumes.getResume, { userId: auth.key.userId, id });
  return resume ? json({ resume }) : noResume(id);
});

export const update = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "resumes:write");
  if (!auth.ok) return auth.response;
  const id = resumeId(request);
  if (!id) return noResume();
  const body = await readJson(request, resumeLimits.text * 4 + 4096);
  if (!body.ok) return body.response;
  const changes = parseResumeUpdate(body.body);
  if (!changes.ok) return failure(400, "invalid_request", changes.message);
  const resume = await ctx.runMutation(internal.agentResumes.updateResume, { userId: auth.key.userId, id, changes: changes.value });
  return resume ? json({ resume }) : noResume(id);
});

/** A one-time link to upload a file to, valid for an hour. Saving it as a resume is a second call. */
export const uploadUrl = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "resumes:write");
  if (!auth.ok) return auth.response;
  return json({ uploadUrl: await ctx.storage.generateUploadUrl(), expiresInSeconds: 3600 });
});

async function readFile(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > cvMaxBytes) return null;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return bytes.length > cvMaxBytes ? null : bytes;
}

const answer = ({ resume, created }: { resume: PublicResume; created: boolean }) => json({ resume, created }, created ? 201 : 200);

export const create = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "resumes:write");
  if (!auth.ok) return auth.response;
  const { userId } = auth.key;
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (type.startsWith("multipart/"))
    return failure(415, "unsupported_media_type", "Send the file as the request body with its own Content-Type, or JSON with file.base64.");

  let input: ResumeInput;
  if (type.startsWith("application/json")) {
    const body = await readJson(request, resumeLimits.jsonBody);
    if (!body.ok) return body.response;
    const parsed = parseResumeInput(body.body);
    if (!parsed.ok) return failure(400, "invalid_request", parsed.message);
    input = parsed.value;
  } else {
    const bytes = await readFile(request);
    if (!bytes) return failure(413, "payload_too_large", "The file is larger than 10 MiB.");
    const parsed = parseResumeUpload(bytes, type || null, new URL(request.url).searchParams);
    if (!parsed.ok) return failure(400, "invalid_request", parsed.message);
    input = parsed.value;
  }

  let fileId: Id<"_storage">;
  if (input.fileId) {
    const claim = await ctx.runQuery(internal.agentResumes.fileClaim, { userId, fileId: input.fileId });
    if (claim.state === "mine") return answer({ resume: claim.resume, created: false });
    if (claim.state !== "free")
      return failure(404, "not_found", "No uploaded file with that fileId. Get a new upload URL, upload the file and send the storageId it returns.");
    const blob = await ctx.storage.get(claim.fileId);
    if (!blob) return failure(404, "not_found", "The uploaded file is gone. Upload it again.");
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const checked = parseStoredFile(head, blob.size, blob.type);
    if (!checked.ok) {
      await ctx.storage.delete(claim.fileId);
      return failure(400, "invalid_request", checked.message + " The upload was removed.");
    }
    fileId = claim.fileId;
  } else {
    const file = input.file!;
    fileId = await ctx.storage.store(new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.contentType }));
  }

  try {
    const result = await ctx.runMutation(internal.agentResumes.saveResume, { userId, fileId, name: input.name, text: input.text });
    if (result.ok) return answer(result);
    if (!input.fileId) await ctx.storage.delete(fileId);
    return failure(400, "invalid_request", result.message);
  } catch (error) {
    if (!input.fileId) await ctx.storage.delete(fileId).catch(() => undefined);
    throw error;
  }
});
