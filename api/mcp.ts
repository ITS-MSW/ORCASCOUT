// MCP server for Mitos. Agents connect over Streamable HTTP at /api/mcp with a personal
// API key and call the same Convex HTTP API that bots use directly (backend/convex/agentApi.ts).

import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

// Mirrors backend/job-stages.ts and backend/agent-api/job-input.ts. api/_mcp.test.js keeps them in step.
export const stages = ["saved", "applied", "interview", "offer", "rejected", "ghosted", "archived"] as const;
export const arrangements = ["remote", "hybrid", "onsite"] as const;
const field = 200;
const posting = 16_000;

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

const status = z.enum(stages).describe("Board stage: saved, applied, interview, offer, rejected, ghosted or archived");
const jobId = z.string().min(1).max(64).describe("The job's id, from list_jobs or a save result");
const clearable = <T extends z.ZodType>(schema: T) => schema.nullable().optional();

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
        "Change a saved job: move it to another stage, fix its fields or add to its notes. Only the fields you send change. " +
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
    serverInfo: { name: "mitos", version: "1.1.0" },
    // A stateless server can't push list changes, so it doesn't promise them.
    capabilities: { tools: { listChanged: false } },
    instructions:
      "Mitos is the user's job application tracker. Check list_jobs before saving to avoid duplicates, save with import_job_from_url " +
      "(a link) or create_job (fields), move jobs between stages and add notes with update_job, and read a job in full with get_job.",
  });

export async function handle(request: Request) {
  // Browsers send the CORS preflight without credentials.
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  const key = requestKey(request.headers);
  if (!key || !isApiKey(key))
    return withCors(unauthorized("Add your Mitos API key as Authorization: Bearer mitos_… Create one in Mitos under Settings, API keys."));

  let forwarded = request;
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
    if (!accept.includes("application/json") || !accept.includes("text/event-stream"))
      headers.set("accept", "application/json, text/event-stream");
    forwarded = new Request(request.url, { method: "POST", headers, body: raw, signal: request.signal });
  }
  return withCors(await mcp(key)(forwarded));
}

export default { fetch: handle };
