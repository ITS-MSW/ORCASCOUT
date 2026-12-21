// MCP server for Mitos. Agents connect over Streamable HTTP at /api/mcp with a personal
// API key and call the same Convex HTTP API that bots use directly (backend/convex/agentApi.ts).

import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

// Mirrors backend/job-stages.ts and backend/agent-api/job-input.ts. api/_mcp.test.js keeps them in step.
export const stages = ["saved", "applied", "interview", "offer", "rejected", "ghosted", "archived"] as const;
export const arrangements = ["remote", "hybrid", "onsite"] as const;
const field = 200;
const posting = 16_000;
// Mirrors backend/agent-api/resume-input.ts and template-input.ts.
export const resumeLimits = { name: 200, text: 50_000 } as const;
export const templateLimits = { title: 200, subject: 300, body: 20_000 } as const;
// Vercel Functions take request bodies up to 4.5 MB, so a file sent inline must stay near 3 MB.
export const inlineBase64 = 4_000_000;

/** The Convex HTTP actions origin: `https://<deployment>.convex.site`. */
export function apiOrigin(env: Record<string, string | undefined> = process.env) {
  const explicit = env.MITOS_API_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const cloud = env.VITE_CONVEX_URL || env.NEXT_PUBLIC_CONVEX_URL;
  if (!cloud) throw new Error("Set NEXT_PUBLIC_CONVEX_URL or MITOS_API_URL.");
  return cloud.replace(/\/+$/, "").replace(/\.convex\.cloud$/, ".convex.site");
}

export function requestKey(headers: Headers) {
  const bearer = headers.get("authorization")?.trim().match(/^Bearer\s+(\S+)$/i)?.[1];
  return bearer ?? (headers.get("x-api-key")?.trim() || undefined);
}

const isApiKey = (value: string) => /^mitos_[A-Za-z0-9_-]{43}$/.test(value);

type ApiError = { code: string; message: string; problem?: string };
type ApiResult = { ok: true; status: number; body: Record<string, any> } | { ok: false; status: number; error: ApiError };

async function callApi(key: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<ApiResult> {
  let response: Response;
  try {
    response = await fetch(apiOrigin() + path, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${key}`,
        "User-Agent": "mitos-mcp",
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    return { ok: false, status: 502, error: { code: "unavailable", message: "Mitos didn't answer. Try again in a moment." } };
  }
  const body = (await response.json().catch(() => null)) as Record<string, any> | null;
  if (response.ok && body) return { ok: true, status: response.status, body };
  const error: ApiError = {
    code: body?.error?.code ?? "http_" + response.status,
    message: body?.error?.message ?? `Mitos answered with HTTP ${response.status}.`,
    ...(body?.error?.details?.problem ? { problem: body.error.details.problem } : {}),
  };
  const retry = response.headers.get("retry-after");
  if (response.status === 429 && retry) error.message += ` Retry after ${retry} seconds.`;
  return { ok: false, status: response.status, error };
}

type Job = Record<string, any>;

/** A job without its notes, which hold most of its size. */
const summary = ({ notes: _notes, ...job }: Job) => job;

const name = (job: Job) => [job.title, job.companyName].filter(Boolean).join(" at ");

/** One line per job: enough for an agent to pick it, update it or spot a duplicate. */
export const jobLine = (job: Job) =>
  `- [${job.status}] ${name(job)}` +
  [job.location, job.remoteType].filter(Boolean).map((value) => ", " + value).join("") +
  ` | id: ${job.id}` +
  (job.url ? ` | ${job.url}` : "");

const jobDetails = (job: Job) =>
  [
    `${name(job)} (${job.status})`,
    `id: ${job.id}`,
    job.url && `url: ${job.url}`,
    job.companyWebsite && `company website: ${job.companyWebsite}`,
    job.location && `location: ${job.location}`,
    job.remoteType && `work mode: ${job.remoteType}`,
    job.salary && `salary: ${job.salary}`,
    job.tags?.length && `tags: ${job.tags.join(", ")}`,
    job.resumeId && `resume sent: ${job.resumeId}`,
    `updated: ${new Date(job.updatedAt).toISOString()}`,
    job.notes ? `\nnotes:\n${job.notes}` : "notes: none",
  ]
    .filter(Boolean)
    .join("\n");

// What an agent should do next for each reason an import fails.
const importHints: Record<string, string> = {
  blocked: "The site refused automated access. Call import_job_from_url again with the posting text as text, or use create_job.",
  not_found: "The link looks dead or the job closed. Check the link with the user, or send the posting text as text.",
  unreadable: "The page had no readable job posting. Send the posting text as text, or use create_job.",
  unsupported: "Send the posting text as text, or use create_job.",
  rate_limited: "Wait a minute, or send the posting text as text.",
  unavailable: "Try again once, then send the posting text as text.",
};

function failed(error: ApiError) {
  const hint = error.problem ? importHints[error.problem] : undefined;
  return {
    isError: true,
    content: [{ type: "text" as const, text: hint ? `${error.message}\n${hint}` : error.message }],
    structuredContent: { error },
  };
}

function ok(text: string, structuredContent: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text }], structuredContent };
}

const saved = (api: ApiResult) => {
  if (!api.ok) return failed(api.error);
  const { job, created } = api.body;
  const text = created
    ? `Saved ${name(job)} (${job.status}). id: ${job.id}`
    : `${name(job)} was already on the board (${job.status}), so nothing new was saved. id: ${job.id}`;
  return ok(text, { created, job: summary(job) });
};

type Resume = Record<string, any>;

const fileSize = (bytes?: number) =>
  bytes === undefined ? undefined : bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** One line per resume version: its name, file type, size, whether agents can read its text, and its id. */
export const resumeLine = (resume: Resume) =>
  `- ${resume.name} (` +
  [resume.fileType ?? "file", fileSize(resume.size), resume.hasText ? "text saved" : "no text"].filter(Boolean).join(", ") +
  `) | id: ${resume.id}`;

const resumeDetails = (resume: Resume) =>
  [
    resume.name,
    `id: ${resume.id}`,
    `file: ${[resume.fileType ?? "unknown type", fileSize(resume.size)].filter(Boolean).join(", ")}`,
    `added: ${new Date(resume.createdAt).toISOString()}`,
    resume.downloadUrl && `download: ${resume.downloadUrl} (opens without a key, keep it private)`,
    resume.text ? `\ntext:\n${resume.text}` : "text: none saved. Add the resume's plain text with update_resume so agents can read it.",
  ]
    .filter(Boolean)
    .join("\n");

const resumeSaved = (api: ApiResult) => {
  if (!api.ok) return failed(api.error);
  const { resume, created } = api.body;
  const text = created
    ? `Added the resume ${resume.name}. id: ${resume.id}`
    : `This file is already in the Resume library as ${resume.name}, so nothing new was added. id: ${resume.id}`;
  return ok(text, { created, resume });
};

type Template = Record<string, any>;

export const templateLine = (template: Template) =>
  `- ${template.title}` +
  (template.subject ? ` | subject: ${template.subject}` : "") +
  (template.tags?.length ? ` | tags: ${template.tags.join(", ")}` : "") +
  ` | id: ${template.id}`;

const templateDetails = (template: Template) =>
  [
    template.title,
    `id: ${template.id}`,
    `subject: ${template.subject ?? "none"}`,
    template.tags?.length && `tags: ${template.tags.join(", ")}`,
    `\nbody:\n${template.body}`,
  ]
    .filter(Boolean)
    .join("\n");

const status = z.enum(stages).describe("Board stage: saved, applied, interview, offer, rejected, ghosted or archived");
const jobId = z.string().min(1).max(64).describe("The job's id, from list_jobs or a save result");
const clearable = <T extends z.ZodType>(schema: T) => schema.nullable().optional();
const resumeId = z.string().min(1).max(64).describe("The resume's id, from list_resumes or add_resume");
const templateId = z.string().min(1).max(64).describe("The template's id, from list_templates or create_template");
const tags = z.array(z.string().max(40)).max(20);

export function registerTools(server: Parameters<Parameters<typeof createMcpHandler>[0]>[0], key: string) {
  server.registerTool(
    "list_jobs",
    {
      title: "List or search saved jobs",
      description:
        "List jobs on the user's Mitos board, newest first, one line each with its stage, role, company, id and link. " +
        "Filter by stage, or search role, company, location and tags with query. Notes are left out: use get_job for one job's notes.",
      inputSchema: z.object({
        status: status.optional().describe("Only jobs in this stage"),
        query: z.string().max(field).optional().describe("Words that must all appear in the role, company, location or tags, for example: react oujda"),
        limit: z.number().int().min(1).max(200).optional().describe("How many jobs to return, 50 by default, 200 at most"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ status: stage, query: search, limit }) => {
      const query = new URLSearchParams({ fields: "summary" });
      if (stage) query.set("status", stage);
      if (search?.trim()) query.set("q", search.trim());
      if (limit) query.set("limit", String(limit));
      const api = await callApi(key, "/api/v1/jobs?" + query);
      if (!api.ok) return failed(api.error);
      const jobs: Job[] = api.body.jobs.map(summary);
      const text = jobs.length
        ? `${jobs.length} job${jobs.length === 1 ? "" : "s"}, newest first:\n` + jobs.map(jobLine).join("\n")
        : "No jobs match.";
      return ok(text, { count: jobs.length, jobs });
    },
  );

  server.registerTool(
    "get_job",
    {
      title: "Read one job",
      description: "Read one saved job in full, including its notes and job description.",
      inputSchema: z.object({ id: jobId }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const api = await callApi(key, "/api/v1/jobs/" + encodeURIComponent(id));
      return api.ok ? ok(jobDetails(api.body.job), { job: api.body.job }) : failed(api.error);
    },
  );

  server.registerTool(
    "create_job",
    {
      title: "Add a job",
      description:
        "Save a job to the user's Mitos board from fields you already know. " +
        "If a job with the same listing link is already saved (tracking parameters and trailing slashes are ignored), Mitos returns it instead of adding a duplicate. " +
        "To save from a listing link without filling the fields, use import_job_from_url.",
      inputSchema: z.object({
        title: z.string().min(1).max(field).describe("Role, for example Senior frontend engineer"),
        companyName: z.string().min(1).max(field).describe("Hiring company"),
        url: z.string().url().max(2048).optional().describe("Link to the job listing"),
        companyWebsite: z.string().max(2048).optional().describe("Company domain or homepage, for example stripe.com"),
        location: z.string().max(field).optional().describe("City and country, for example Casablanca, Morocco"),
        salary: z.string().max(field).optional().describe("Salary as written in the listing"),
        remoteType: z.enum(arrangements).optional().describe("Work mode"),
        notes: z.string().max(posting).optional().describe("Job description or the user's notes"),
        tags: z.array(z.string().max(40)).max(20).optional(),
        status: status.optional().describe("Board stage, saved when left out"),
        resumeId: resumeId.optional().describe("The resume sent for this job, from list_resumes or add_resume"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => saved(await callApi(key, "/api/v1/jobs", { method: "POST", body: args })),
  );

  server.registerTool(
    "import_job_from_url",
    {
      title: "Import a job from a listing",
      description:
        "Read a public job listing (LinkedIn, Indeed, Greenhouse, Lever or a company careers page) and save it with its role, company, " +
        "location, salary and description. Send url, text or both. When a site blocks reading, the error says so: send the posting text as text. " +
        "If the same listing is already saved, Mitos returns it instead of adding a duplicate. Uses the user's monthly import allowance.",
      inputSchema: z
        .object({
          url: z.string().url().max(16_384).optional().describe("Public link to one job listing"),
          text: z.string().min(1).max(posting).optional().describe("The posting text, when the link can't be read"),
          status: status.optional().describe("Board stage, saved when left out"),
        })
        .refine((value) => value.url || value.text, { message: "Send url, text or both." })
        .meta({ anyOf: [{ required: ["url"] }, { required: ["text"] }] }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => saved(await callApi(key, "/api/v1/jobs/import", { method: "POST", body: args })),
  );

  server.registerTool(
    "update_job",
    {
      title: "Update a job",
      description:
        "Change a saved job: move it to another stage, fix its fields, add to its notes or record the resume you sent. Only the fields you send change. " +
        "Send null to clear an optional field. Use appendNotes to add a line without rewriting the notes.",
      inputSchema: z.object({
        id: jobId,
        status: status.optional(),
        appendNotes: z.string().min(1).max(posting).optional().describe("Text added after the current notes, for example: Recruiter call booked for Monday"),
        title: z.string().min(1).max(field).optional(),
        companyName: z.string().min(1).max(field).optional(),
        url: clearable(z.string().url().max(2048)),
        companyWebsite: clearable(z.string().max(2048)),
        location: clearable(z.string().max(field)),
        salary: clearable(z.string().max(field)),
        remoteType: clearable(z.enum(arrangements)),
        notes: clearable(z.string().max(posting)).describe("Replaces all notes"),
        tags: z.array(z.string().max(40)).max(20).optional().describe("Replaces all tags"),
        resumeId: clearable(resumeId).describe("The resume sent for this job, from list_resumes. null takes it off"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ id, ...changes }) => {
      const api = await callApi(key, "/api/v1/jobs/" + encodeURIComponent(id), { method: "PATCH", body: changes });
      if (!api.ok) return failed(api.error);
      const job = api.body.job;
      return ok(`Updated ${name(job)} (${job.status}). id: ${job.id}`, { job: summary(job) });
    },
  );

  server.registerTool(
    "set_job_status",
    {
      title: "Move a job to another stage",
      description:
        "Move a saved job to another board stage, for example to applied after sending an application or to interview after a recruiter replies. " +
        "Add a note to say why. Use update_job to change other fields.",
      inputSchema: z.object({
        id: jobId,
        status,
        note: z.string().min(1).max(posting).optional().describe("Added after the job's notes, for example: Applied with the frontend resume"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ id, status: stage, note }) => {
      const api = await callApi(key, "/api/v1/jobs/" + encodeURIComponent(id), {
        method: "PATCH",
        body: { status: stage, ...(note ? { appendNotes: note } : {}) },
      });
      if (!api.ok) return failed(api.error);
      const job = api.body.job;
      return ok(`Moved ${name(job)} to ${job.status}. id: ${job.id}`, { job: summary(job) });
    },
  );

  server.registerTool(
    "list_resumes",
    {
      title: "List resumes",
      description:
        "List the resume versions in the user's Resume library, newest first, with their file type, size, whether their text is saved, and id. " +
        "Use get_resume to read one.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const api = await callApi(key, "/api/v1/resumes");
      if (!api.ok) return failed(api.error);
      const resumes: Resume[] = api.body.resumes;
      const text = resumes.length
        ? `${resumes.length} resume${resumes.length === 1 ? "" : "s"}, newest first:\n` + resumes.map(resumeLine).join("\n")
        : "The Resume library is empty.";
      return ok(text, { count: resumes.length, resumes });
    },
  );

  server.registerTool(
    "get_resume",
    {
      title: "Read one resume",
      description: "Read one resume version: its saved plain text, when there is one, and a link to download the file.",
      inputSchema: z.object({ id: resumeId }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const api = await callApi(key, "/api/v1/resumes/" + encodeURIComponent(id));
      return api.ok ? ok(resumeDetails(api.body.resume), { resume: api.body.resume }) : failed(api.error);
    },
  );

  server.registerTool(
    "start_resume_upload",
    {
      title: "Get a link to upload a resume file",
      description:
        "Get a one-time link to upload a resume file of any size up to 10 MiB, for agents that can run a command or send an HTTP request. " +
        "POST the file to the link, then call add_resume with the storageId it returns as fileId. " +
        "To send a small file (under about 3 MB) in one step, call add_resume with file.base64 instead.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async () => {
      const api = await callApi(key, "/api/v1/resumes/upload-url", { method: "POST", body: {} });
      if (!api.ok) return failed(api.error);
      const { uploadUrl, expiresInSeconds } = api.body;
      const text =
        `Upload the file within an hour, for example:\n` +
        `curl -X POST '${uploadUrl}' -H 'Content-Type: application/pdf' --data-binary @resume.pdf\n` +
        `Use the file's real type (application/pdf, application/vnd.openxmlformats-officedocument.wordprocessingml.document, image/png, image/jpeg or image/webp). ` +
        `It answers {"storageId": "..."}. Then call add_resume with a name and fileId set to that storageId.`;
      return ok(text, { uploadUrl, expiresInSeconds });
    },
  );

  server.registerTool(
    "add_resume",
    {
      title: "Add a resume",
      description:
        "Add a resume version to the user's Resume library: a PDF, Word (.docx), PNG, JPEG or WebP file up to 10 MiB, with a name such as Frontend 2026. " +
        "Send the file as fileId (from start_resume_upload) or as file.base64 (files under about 3 MB). " +
        "Add the resume's plain text as text so agents can read it later. Sending the same file again returns the saved version.",
      inputSchema: z
        .object({
          name: z.string().min(1).max(resumeLimits.name).describe("Version name shown in the Resume library, for example Frontend 2026"),
          fileId: z.string().min(1).max(128).optional().describe("The storageId returned after uploading to a start_resume_upload link"),
          file: z
            .object({
              base64: z.string().min(1).max(inlineBase64).describe("The file's bytes in base64"),
              contentType: z.string().max(200).optional().describe("For example application/pdf"),
              filename: z.string().max(255).optional().describe("For example resume.pdf"),
            })
            .optional()
            .describe("The file itself, for files under about 3 MB"),
          text: z.string().min(1).max(resumeLimits.text).optional().describe("The resume's plain text"),
        })
        .refine((value) => Boolean(value.fileId) !== Boolean(value.file), { message: "Send fileId or file, not both." })
        .meta({ oneOf: [{ required: ["fileId"] }, { required: ["file"] }] }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => resumeSaved(await callApi(key, "/api/v1/resumes", { method: "POST", body: args })),
  );

  server.registerTool(
    "update_resume",
    {
      title: "Rename a resume or change its text",
      description: "Rename a resume version or replace its saved plain text. Send null as text to remove it. The file itself doesn't change: add a new version for a new file.",
      inputSchema: z.object({
        id: resumeId,
        name: z.string().min(1).max(resumeLimits.name).optional(),
        text: clearable(z.string().max(resumeLimits.text)).describe("Replaces the saved text"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id, ...changes }) => {
      const api = await callApi(key, "/api/v1/resumes/" + encodeURIComponent(id), { method: "PATCH", body: changes });
      if (!api.ok) return failed(api.error);
      const resume = api.body.resume;
      return ok(`Updated the resume ${resume.name}. id: ${resume.id}`, { resume });
    },
  );

  server.registerTool(
    "list_templates",
    {
      title: "List or search message templates",
      description:
        "List the user's reusable message templates (cover notes, follow-ups, outreach), newest first, one line each with title, subject, tags and id. " +
        "Search with query, or filter with tags. Bodies are left out: use get_template to read one.",
      inputSchema: z.object({
        query: z.string().max(templateLimits.title).optional().describe("Words that must all appear in the title, subject or body"),
        tags: tags.optional().describe("Keep templates that have any of these tags"),
        limit: z.number().int().min(1).max(200).optional().describe("How many to return, 50 by default"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query: search, tags: tagged, limit }) => {
      const query = new URLSearchParams({ fields: "summary" });
      if (search?.trim()) query.set("q", search.trim());
      for (const tag of tagged ?? []) query.append("tag", tag);
      if (limit) query.set("limit", String(limit));
      const api = await callApi(key, "/api/v1/templates?" + query);
      if (!api.ok) return failed(api.error);
      const templates: Template[] = api.body.templates;
      const text = templates.length
        ? `${templates.length} template${templates.length === 1 ? "" : "s"}, newest first:\n` + templates.map(templateLine).join("\n")
        : "No templates match.";
      return ok(text, { count: templates.length, templates });
    },
  );

  server.registerTool(
    "get_template",
    {
      title: "Read one template",
      description: "Read one message template with its subject and full body. Placeholders in brackets, such as [Company], are kept as written.",
      inputSchema: z.object({ id: templateId }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      const api = await callApi(key, "/api/v1/templates/" + encodeURIComponent(id));
      return api.ok ? ok(templateDetails(api.body.template), { template: api.body.template }) : failed(api.error);
    },
  );

  server.registerTool(
    "create_template",
    {
      title: "Add a message template",
      description:
        "Save a reusable message in the user's Templates library. Use brackets for the parts to fill in, for example [Company] or [Role]. " +
        "Saving the same title, subject and body again returns the saved template.",
      inputSchema: z.object({
        title: z.string().min(1).max(templateLimits.title).describe("For example Follow-up after an interview"),
        subject: z.string().max(templateLimits.subject).optional().describe("Email subject, when the message is an email"),
        body: z.string().min(1).max(templateLimits.body).describe("The message"),
        tags: tags.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const api = await callApi(key, "/api/v1/templates", { method: "POST", body: args });
      if (!api.ok) return failed(api.error);
      const { template, created } = api.body;
      const text = created
        ? `Saved the template ${template.title}. id: ${template.id}`
        : `The template ${template.title} was already saved, so nothing new was added. id: ${template.id}`;
      return ok(text, { created, template: { ...template, body: undefined } });
    },
  );

  server.registerTool(
    "update_template",
    {
      title: "Edit a message template",
      description: "Change a saved template. Only the fields you send change. Send null as subject to remove it. tags replaces all tags.",
      inputSchema: z.object({
        id: templateId,
        title: z.string().min(1).max(templateLimits.title).optional(),
        subject: clearable(z.string().max(templateLimits.subject)),
        body: z.string().min(1).max(templateLimits.body).optional().describe("Replaces the whole message"),
        tags: tags.optional().describe("Replaces all tags"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ id, ...changes }) => {
      const api = await callApi(key, "/api/v1/templates/" + encodeURIComponent(id), { method: "PATCH", body: changes });
      if (!api.ok) return failed(api.error);
      const template = api.body.template;
      return ok(`Updated the template ${template.title}. id: ${template.id}`, { template: { ...template, body: undefined } });
    },
  );
}

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, X-API-Key, Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version, WWW-Authenticate",
  "Access-Control-Max-Age": "86400",
};

function withCors(response: Response) {
  const headers = new Headers(response.headers);
  for (const [header, value] of Object.entries(corsHeaders)) headers.set(header, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function unauthorized(message: string) {
  return new Response(JSON.stringify({ error: { code: "unauthorized", message } }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="Mitos"' },
  });
}

/** Whether a client is connecting, so a wrong key fails at setup and not on the first tool call. */
function connecting(body: unknown) {
  const methods = (Array.isArray(body) ? body : [body]).map((item: any) => item?.method);
  return methods.includes("initialize") || methods.includes("server/discover");
}

// Keys this warm instance has already checked, by SHA-256, so reconnecting skips a round trip to Mitos.
// Tool calls still go through Mitos, which checks the key, its permissions and its limits on every request.
const checkedKeys = new Map<string, number>();
const checkFor = 5 * 60_000;

async function fingerprint(key: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Buffer.from(digest).toString("hex");
}

async function keyIsValid(key: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const id = await fingerprint(key);
  if ((checkedKeys.get(id) ?? 0) > Date.now()) return { ok: true };
  const check = await callApi(key, "/api/v1/me");
  if (!check.ok && (check.status === 401 || check.status === 403)) {
    checkedKeys.delete(id);
    return { ok: false, message: check.error.message };
  }
  if (check.ok) {
    if (checkedKeys.size >= 1000) checkedKeys.clear();
    checkedKeys.set(id, Date.now() + checkFor);
  }
  return { ok: true };
}

/** Forget checked keys. Tests use it. */
export const forgetCheckedKeys = () => checkedKeys.clear();

const mcp = (key: string) =>
  createMcpHandler((server) => registerTools(server, key), {
    serverInfo: { name: "mitos", version: "1.3.0" },
    // A stateless server can't push list changes, so it doesn't promise them.
    capabilities: { tools: { listChanged: false } },
    instructions:
      "Mitos is the user's job application tracker. Check list_jobs before saving to avoid duplicates, save with import_job_from_url " +
      "(a link) or create_job (fields), move a job with set_job_status, change it with update_job and read it in full with get_job. " +
      "The Resume library holds the user's resume files: list_resumes, get_resume, add_resume (start_resume_upload for large files) and update_resume. " +
      "The Templates library holds reusable messages: list_templates, get_template, create_template and update_template.",
  });

export async function handle(request: Request) {
  // Browsers send the CORS preflight without credentials.
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const key = requestKey(request.headers);
  if (!key || !isApiKey(key))
    return withCors(unauthorized("Add your Mitos API key as Authorization: Bearer mitos_… Create one in Mitos under Settings, API keys."));

  let forwarded = request;
  let streams = true;
  if (request.method === "POST") {
    const raw = await request.text();
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      body = undefined;
    }
    if (body !== undefined && connecting(body)) {
      const check = await keyIsValid(key);
      if (!check.ok) return withCors(unauthorized(check.message));
    }
    // Accept clients that send only one of the two media types the transport asks for.
    const headers = new Headers(request.headers);
    const accept = headers.get("accept") ?? "";
    streams = accept.toLowerCase().includes("text/event-stream");
    if (!accept.includes("application/json") || !streams) headers.set("accept", "application/json, text/event-stream");
    forwarded = new Request(request.url, { method: "POST", headers, body: raw, signal: request.signal });
  }
  const response = await mcp(key)(forwarded);
  return withCors(streams ? response : await asJson(response));
}

/**
 * A stateless POST answers with one short event stream. A client that didn't ask for
 * text/event-stream gets the same JSON-RPC message (or batch) as plain application/json.
 */
export async function asJson(response: Response) {
  if (!response.headers.get("content-type")?.toLowerCase().startsWith("text/event-stream")) return response;
  const messages: unknown[] = [];
  for (const event of (await response.text()).split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (data) messages.push(JSON.parse(data));
  }
  const headers = new Headers(response.headers);
  headers.set("content-type", "application/json");
  headers.delete("content-length");
  if (!messages.length) return new Response(null, { status: response.status === 200 ? 202 : response.status, headers });
  return new Response(JSON.stringify(messages.length === 1 ? messages[0] : messages), { status: response.status, headers });
}

export default { fetch: handle };
