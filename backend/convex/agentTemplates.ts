// Template routes of the agent HTTP API: list, read, add and change the reusable messages
// in the Templates library (email_templates). Registered in http.ts. See specs/agent-api.md.

import { v, type Infer } from "convex/values";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { authorize, route } from "./agentApi";
import { failure, json, pathId, readJson } from "../agent-api/http";
import { matchesTemplate, parseTemplateInput, parseTemplateListQuery, parseTemplateUpdate } from "../agent-api/template-input";

const publicTemplate = v.object({
  id: v.id("email_templates"),
  title: v.string(),
  subject: v.optional(v.string()),
  body: v.optional(v.string()),
  tags: v.array(v.string()),
  createdAt: v.number(),
});
type PublicTemplate = Infer<typeof publicTemplate>;

const toPublic = (template: Doc<"email_templates">): PublicTemplate => ({
  id: template._id,
  title: template.title,
  subject: template.subject,
  body: template.body,
  tags: template.tags ?? [],
  createdAt: template.createdAt,
});

async function owned(ctx: Pick<QueryCtx, "db">, userId: Id<"users">, id: string) {
  const templateId = ctx.db.normalizeId("email_templates", id);
  const template = templateId && (await ctx.db.get("email_templates", templateId));
  return template && template.userId === userId ? template : null;
}

export const listTemplates = internalQuery({
  args: {
    userId: v.id("users"),
    q: v.optional(v.string()),
    tags: v.array(v.string()),
    limit: v.number(),
    fields: v.union(v.literal("summary"), v.literal("full")),
  },
  returns: v.array(publicTemplate),
  handler: async (ctx, { userId, q, tags, limit, fields }) => {
    const rows: Doc<"email_templates">[] = [];
    const query = ctx.db.query("email_templates").withIndex("by_user", (index) => index.eq("userId", userId)).order("desc");
    for await (const template of query) {
      if (matchesTemplate(template, q, tags)) rows.push(template);
      if (rows.length >= limit) break;
    }
    // Summaries leave out the body, which holds most of a template's size.
    return rows.map((template) => (fields === "summary" ? { ...toPublic(template), body: undefined } : toPublic(template)));
  },
});

export const getTemplate = internalQuery({
  args: { userId: v.id("users"), id: v.string() },
  returns: v.union(publicTemplate, v.null()),
  handler: async (ctx, { userId, id }) => {
    const template = await owned(ctx, userId, id);
    return template && toPublic(template);
  },
});

const templateFields = v.object({ title: v.string(), subject: v.optional(v.string()), body: v.string(), tags: v.array(v.string()) });

/** Save a template unless one with the same title and body exists, so retries stay safe. */
export const createTemplate = internalMutation({
  args: { userId: v.id("users"), template: templateFields },
  returns: v.object({ template: publicTemplate, created: v.boolean() }),
  handler: async (ctx, { userId, template }) => {
    const query = ctx.db.query("email_templates").withIndex("by_user", (index) => index.eq("userId", userId));
    for await (const existing of query)
      if (existing.title === template.title && existing.body === template.body && (existing.subject ?? undefined) === template.subject)
        return { template: toPublic(existing), created: false };
    const id = await ctx.db.insert("email_templates", { userId, ...template, createdAt: Date.now() });
    const saved = await ctx.db.get("email_templates", id);
    if (!saved) throw new Error("The new template could not be read back.");
    return { template: toPublic(saved), created: true };
  },
});

export const updateTemplate = internalMutation({
  args: {
    userId: v.id("users"),
    id: v.string(),
    changes: v.object({
      title: v.optional(v.string()),
      subject: v.optional(v.union(v.string(), v.null())),
      body: v.optional(v.string()),
      tags: v.optional(v.array(v.string())),
    }),
  },
  returns: v.union(publicTemplate, v.null()),
  handler: async (ctx, { userId, id, changes }) => {
    const template = await owned(ctx, userId, id);
    if (!template) return null;
    const patch: Partial<Doc<"email_templates">> = {};
    for (const [name, value] of Object.entries(changes)) (patch as Record<string, unknown>)[name] = value ?? undefined;
    await ctx.db.patch("email_templates", template._id, patch);
    const saved = await ctx.db.get("email_templates", template._id);
    if (!saved) throw new Error("The template could not be read back.");
    return toPublic(saved);
  },
});

// A 20,000 character body in a non-Latin script takes more than 64 KB.
const templateBodyBytes = 128 * 1024;

const templateId = (request: Request) => pathId(request, "/api/v1/templates/");
const noTemplate = (id?: string) =>
  failure(404, "not_found", `No template with ${id ? "id " + id : "that id"} is in this library. List templates to find its id.`);

export const list = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "templates:read");
  if (!auth.ok) return auth.response;
  const query = parseTemplateListQuery(new URL(request.url).searchParams);
  if (!query.ok) return failure(400, "invalid_request", query.message);
  return json({ templates: await ctx.runQuery(internal.agentTemplates.listTemplates, { userId: auth.key.userId, ...query.value }) });
});

export const getOne = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "templates:read");
  if (!auth.ok) return auth.response;
  const id = templateId(request);
  if (!id) return noTemplate();
  const template = await ctx.runQuery(internal.agentTemplates.getTemplate, { userId: auth.key.userId, id });
  return template ? json({ template }) : noTemplate(id);
});

export const create = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "templates:write");
  if (!auth.ok) return auth.response;
  const body = await readJson(request, templateBodyBytes);
  if (!body.ok) return body.response;
  const input = parseTemplateInput(body.body);
  if (!input.ok) return failure(400, "invalid_request", input.message);
  const result = await ctx.runMutation(internal.agentTemplates.createTemplate, { userId: auth.key.userId, template: input.value });
  return json(result, result.created ? 201 : 200);
});

export const update = route(async (ctx, request) => {
  const auth = await authorize(ctx, request, "templates:write");
  if (!auth.ok) return auth.response;
  const id = templateId(request);
  if (!id) return noTemplate();
  const body = await readJson(request, templateBodyBytes);
  if (!body.ok) return body.response;
  const changes = parseTemplateUpdate(body.body);
  if (!changes.ok) return failure(400, "invalid_request", changes.message);
  const template = await ctx.runMutation(internal.agentTemplates.updateTemplate, { userId: auth.key.userId, id, changes: changes.value });
  return template ? json({ template }) : noTemplate(id);
});
