// MCP server for Mitos. Agents connect over Streamable HTTP at /api/mcp with a personal
// API key and call the same Convex HTTP API that bots use directly (backend/convex/agentApi.ts).

import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

// Mirrors backend/job-stages.ts and backend/agent-api/job-input.ts. api/mcp.test.js keeps them in step.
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

type ApiResult = { ok: true; status: number; body: Record<string, unknown> } | { ok: false; status: number; message: string };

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
    return { ok: false, status: 502, message: "Mitos didn't answer. Try again in a moment." };
  }
  const body = (await response.json().catch(() => null)) as Record<string, any> | null;
  if (response.ok && body) return { ok: true, status: response.status, body };
  const message = body?.error?.message ?? `Mitos answered with HTTP ${response.status}.`;
  return { ok: false, status: response.status, message };
}

const jobSummary = (job: any) =>
  [job.title, job.companyName].filter(Boolean).join(" at ") + (job.status ? ` (${job.status})` : "");

function result(api: ApiResult, describe: (body: Record<string, any>) => string) {
  if (!api.ok) return { isError: true, content: [{ type: "text" as const, text: api.message }] };
  return {
    content: [{ type: "text" as const, text: describe(api.body) + "\n\n" + JSON.stringify(api.body) }],
    structuredContent: api.body,
  };
}

const saved = (body: Record<string, any>) =>
  body.created ? `Saved ${jobSummary(body.job)} to the board.` : `${jobSummary(body.job)} was already on the board, so nothing new was saved.`;

const status = z.enum(stages).describe("Board stage. New jobs go to saved when this is left out.");

export function registerTools(server: Parameters<Parameters<typeof createMcpHandler>[0]>[0], key: string) {
  server.registerTool(
    "create_job",
    {
      title: "Add a job",
      description:
        "Save a job application to the user's Mitos board from fields you already know. " +
        "If a job with the same listing URL is already saved, Mitos returns it instead of adding a duplicate. " +
        "To save a job from a listing link without filling the fields, use import_job_from_url.",
      inputSchema: z.object({
        title: z.string().min(1).max(field).describe("Role, for example Senior frontend engineer"),
        companyName: z.string().min(1).max(field).describe("Hiring company"),
        url: z.string().url().max(2048).optional().describe("Link to the job listing"),
        companyWebsite: z.string().max(2048).optional().describe("Company domain or homepage, for example stripe.com"),
        location: z.string().max(field).optional(),
        salary: z.string().max(field).optional().describe("Salary as written in the listing"),
        remoteType: z.enum(arrangements).optional(),
        notes: z.string().max(posting).optional().describe("Job description or the user's notes"),
        tags: z.array(z.string().max(40)).max(20).optional(),
        status: status.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => result(await callApi(key, "/api/v1/jobs", { method: "POST", body: args }), saved),
  );

  server.registerTool(
    "import_job_from_url",
    {
      title: "Import a job from a listing",
      description:
        "Read a public job listing (LinkedIn, Indeed or a company careers page) and save it to the user's Mitos board " +
        "with its role, company, location, salary and description. If the site blocks reading, pass the posting text as text. " +
        "If the same listing is already saved, Mitos returns it instead of adding a duplicate.",
      inputSchema: z
        .object({
          url: z.string().url().max(16_384).optional().describe("Public link to the job listing"),
          text: z.string().max(posting).optional().describe("The posting text, when the link can't be read"),
          status: status.optional(),
        })
        .refine((value) => value.url || value.text, { message: "Send url, text or both." }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (args) => result(await callApi(key, "/api/v1/jobs/import", { method: "POST", body: args }), saved),
  );

  server.registerTool(
    "list_jobs",
    {
      title: "List saved jobs",
      description: "List jobs on the user's Mitos board, newest first, optionally only one stage. Use it to check what is already saved.",
      inputSchema: z.object({
        status: status.optional().describe("Only jobs in this stage"),
        limit: z.number().int().min(1).max(200).optional().describe("How many jobs to return, 50 by default"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ status: stage, limit }) => {
      const query = new URLSearchParams();
      if (stage) query.set("status", stage);
      if (limit) query.set("limit", String(limit));
      const path = "/api/v1/jobs" + (query.size ? "?" + query : "");
      return result(await callApi(key, path), (body) =>
        body.jobs.length ? body.jobs.map((job: any) => "- " + jobSummary(job)).join("\n") : "No jobs match.",
      );
    },
  );
}

function unauthorized(message: string) {
  return new Response(JSON.stringify({ error: { code: "unauthorized", message } }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="Mitos"' },
  });
}

/** Check the key with Mitos when a client connects, so a wrong key fails at setup and not on the first tool call. */
async function connecting(request: Request) {
  if (request.method !== "POST") return false;
  const message = await request.clone().json().catch(() => null);
  const methods = (Array.isArray(message) ? message : [message]).map((item) => item?.method);
  return methods.includes("initialize") || methods.includes("server/discover");
}

export async function handle(request: Request) {
  const key = requestKey(request.headers);
  if (!key || !isApiKey(key))
    return unauthorized("Add your Mitos API key as Authorization: Bearer mitos_… Create one in Mitos under Settings, API keys.");
  if (await connecting(request)) {
    const check = await callApi(key, "/api/v1/me");
    if (!check.ok && (check.status === 401 || check.status === 403)) return unauthorized(check.message);
  }
  const handler = createMcpHandler((server) => registerTools(server, key), {
    serverInfo: { name: "mitos", version: "1.0.0" },
    instructions:
      "Mitos is the user's job application tracker. Use these tools to save jobs the user wants to track and to check what is already saved.",
  });
  return handler(request);
}

export default { fetch: handle };
