import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { agentRoutes, allScopes, createKey, signedInUser } from "../backend/agent-api/test-backend.js";
import { stages as backendStages, arrangements as backendArrangements } from "../backend/job-stages";
import { limits } from "../backend/agent-api/job-input";
import { resumeLimits as backendResumeLimits } from "../backend/agent-api/resume-input";
import { templateLimits as backendTemplateLimits } from "../backend/agent-api/template-input";
import { apiOrigin, arrangements, asJson, forgetCheckedKeys, handle, inlineBase64, resumeLimits, stages, templateLimits } from "./mcp";

// A real MCP client talks to the MCP function, which calls the agent HTTP API
// routes from backend/convex/agentApi.ts backed by an in-memory database.
let mitos, mcp, account, key;
const apiCalls = [];

beforeAll(async () => {
  account = await signedInUser();
  ({ key } = await createKey(account.ctx, "Claude", allScopes));
  const routes = agentRoutes(account.ctx);
  mitos = Bun.serve({
    port: 0,
    fetch: (request) => {
      apiCalls.push(`${request.method} ${new URL(request.url).pathname}`);
      return routes(request);
    },
  });
  process.env.MITOS_API_URL = mitos.url.origin;
  mcp = Bun.serve({ port: 0, fetch: handle });
});

afterAll(() => {
  mitos?.stop(true);
  mcp?.stop(true);
});

const post = (body, headers = {}) =>
  handle(
    new Request("https://orcascout.vercel.app/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "MCP-Protocol-Version": "2025-03-26", ...headers },
      body: JSON.stringify(body),
    }),
  );

async function connect(apiKey) {
  const client = new Client({ name: "mitos-test", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL("/api/mcp", mcp.url), {
    requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
  });
  await client.connect(transport);
  return client;
}

describe("Mitos MCP server", () => {
  test("mirrors the backend's stages, work arrangements and API origin", () => {
    expect(stages).toEqual([...backendStages]);
    expect(arrangements).toEqual(Object.keys(backendArrangements));
    expect(limits.field).toBe(200);
    expect(resumeLimits).toEqual({ name: backendResumeLimits.name, text: backendResumeLimits.text });
    expect(templateLimits).toEqual({ title: backendTemplateLimits.title, subject: backendTemplateLimits.subject, body: backendTemplateLimits.body });
    // An inline file must fit in a Vercel Function request body (4.5 MB).
    expect(inlineBase64 + backendResumeLimits.text * 4).toBeLessThan(4.5 * 1000 * 1000);
    expect(apiOrigin({ NEXT_PUBLIC_CONVEX_URL: "https://happy-otter-123.convex.cloud" })).toBe("https://happy-otter-123.convex.site");
    expect(apiOrigin({ MITOS_API_URL: "https://api.example.com/", NEXT_PUBLIC_CONVEX_URL: "x" })).toBe("https://api.example.com");
  });

  test("refuses clients without a valid key", async () => {
    const missing = await handle(new Request("https://orcascout.vercel.app/api/mcp", { method: "POST", body: "{}" }));
    expect(missing.status).toBe(401);
    expect(missing.headers.get("WWW-Authenticate")).toContain("Bearer");
    const unknownKey = "mitos_" + "A".repeat(43);
    await expect(connect(unknownKey)).rejects.toThrow();
  });

  test("lists its tools, advertises no list changes and describes import inputs", async () => {
    const client = await connect(key);
    expect(client.getServerCapabilities().tools.listChanged).toBe(false);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "add_resume", "create_job", "create_template", "get_job", "get_resume", "get_template", "import_job_from_url",
      "list_jobs", "list_resumes", "list_templates", "set_job_status", "start_resume_upload", "update_job", "update_resume",
      "update_template",
    ]);
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    expect(byName.list_jobs.annotations.readOnlyHint).toBe(true);
    expect(byName.get_job.annotations.readOnlyHint).toBe(true);
    expect(byName.update_job.annotations.destructiveHint).toBe(true);
    expect(byName.import_job_from_url.inputSchema.anyOf).toEqual([{ required: ["url"] }, { required: ["text"] }]);
    expect(byName.add_resume.inputSchema.oneOf).toEqual([{ required: ["fileId"] }, { required: ["file"] }]);
    expect(byName.add_resume.inputSchema.anyOf).toBeUndefined();
    expect(byName.set_job_status.inputSchema.properties.status.enum).toEqual([...backendStages]);
    expect(byName.set_job_status.inputSchema.required).toEqual(["id", "status"]);
    for (const name of ["list_resumes", "get_resume", "list_templates", "get_template"]) expect(byName[name].annotations.readOnlyHint).toBe(true);
    await client.close();
  });

  test("saves, dedupes, searches, reads and updates jobs with short text results", async () => {
    const client = await connect(key);
    const notes = "A long job description. ".repeat(200);
    const created = await client.callTool({
      name: "create_job",
      arguments: {
        title: "Staff engineer", companyName: "Initech", url: "https://initech.example/jobs/7?utm_source=bot",
        status: "applied", remoteType: "hybrid", location: "Oujda", notes,
      },
    });
    expect(created.isError).toBeFalsy();
    const id = created.structuredContent.job.id;
    expect(created.content).toHaveLength(1);
    expect(created.content[0].text).toBe(`Saved Staff engineer at Initech (applied). id: ${id}`);
    expect(created.structuredContent).toMatchObject({ created: true, job: { companyName: "Initech", remoteType: "hybrid", url: "https://initech.example/jobs/7" } });
    expect(created.structuredContent.job.notes).toBeUndefined();

    const again = await client.callTool({
      name: "create_job",
      arguments: { title: "Staff engineer", companyName: "Initech", url: "https://initech.example/jobs/7/?trk=feed" },
    });
    expect(again.content[0].text).toContain("already on the board");
    expect(account.db.tables.jobs).toHaveLength(1);

    const listed = await client.callTool({ name: "list_jobs", arguments: { status: "applied", query: "initech oujda" } });
    expect(listed.content[0].text).toBe(
      `1 job, newest first:\n- [applied] Staff engineer at Initech, Oujda, hybrid | id: ${id} | https://initech.example/jobs/7`,
    );
    expect(listed.structuredContent).toMatchObject({ count: 1, jobs: [{ id }] });
    expect(listed.structuredContent.jobs[0].notes).toBeUndefined();
    expect(JSON.stringify(listed).length).toBeLessThan(1000);
    expect((await client.callTool({ name: "list_jobs", arguments: { query: "globex" } })).content[0].text).toBe("No jobs match.");

    const read = await client.callTool({ name: "get_job", arguments: { id } });
    expect(read.content[0].text).toStartWith(`Staff engineer at Initech (applied)\nid: ${id}`);
    expect(read.content[0].text).toContain(notes.trim());
    expect(read.structuredContent.job.notes).toBe(notes.trim());

    const updated = await client.callTool({ name: "update_job", arguments: { id, status: "interview", appendNotes: "Call on Monday", location: null } });
    expect(updated.content[0].text).toBe(`Updated Staff engineer at Initech (interview). id: ${id}`);
    expect(account.db.tables.jobs[0]).toMatchObject({ status: "interview", notes: notes.trim() + "\n\nCall on Monday" });
    expect(account.db.tables.jobs[0].location).toBeUndefined();

    const unknown = await client.callTool({ name: "get_job", arguments: { id: "jobs:999" } });
    expect(unknown.isError).toBe(true);
    expect(unknown.structuredContent.error.code).toBe("not_found");
    await client.close();
  });

  test("a failed import says why and what to send instead", async () => {
    const client = await connect(key);
    const runAction = account.ctx.runAction;
    account.ctx.runAction = async () => ({ ok: false, message: "This site blocks automated reading (HTTP 403 or a bot check).", problem: "blocked" });
    const blocked = await client.callTool({ name: "import_job_from_url", arguments: { url: "https://hiring.cafe/viewjob/abc" } });
    account.ctx.runAction = runAction;
    expect(blocked.isError).toBe(true);
    expect(blocked.content[0].text).toContain("blocks automated reading");
    expect(blocked.content[0].text).toContain("posting text as text");
    expect(blocked.structuredContent.error).toEqual({ code: "import_failed", message: expect.any(String), problem: "blocked" });
    const empty = await client.callTool({ name: "import_job_from_url", arguments: {} });
    expect(empty.isError).toBe(true);
    await client.close();
  });

  test("answers browser preflights without a key and adds CORS headers to every answer", async () => {
    const preflight = await handle(new Request("https://orcascout.vercel.app/api/mcp", { method: "OPTIONS" }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
    expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain("Mcp-Protocol-Version");
    const refused = await handle(new Request("https://orcascout.vercel.app/api/mcp", { method: "POST", body: "{}" }));
    expect(refused.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(refused.headers.get("Access-Control-Expose-Headers")).toContain("WWW-Authenticate");
  });

  test("accepts clients that ask for JSON only and checks a key once per warm instance", async () => {
    forgetCheckedKeys();
    apiCalls.length = 0;
    const initialize = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "curl", version: "1" } } };
    const first = await post(initialize, { Accept: "application/json" });
    expect(first.status).toBe(200);
    expect(first.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(first.headers.get("Content-Type")).toBe("application/json");
    const json = await first.json();
    expect(json).toMatchObject({ jsonrpc: "2.0", id: 1, result: { capabilities: { tools: { listChanged: false } } } });
    const any = await post(initialize, { Accept: "*/*" });
    expect(any.status).toBe(200);
    expect(any.headers.get("Content-Type")).toBe("application/json");
    expect((await any.json()).id).toBe(1);
    const streamed = await post(initialize, { Accept: "application/json, text/event-stream" });
    expect(streamed.headers.get("Content-Type")).toStartWith("text/event-stream");
    expect(await streamed.text()).toStartWith("event: message\n");
    const listed = await post({ jsonrpc: "2.0", id: 3, method: "tools/list" }, { Accept: "application/json" });
    expect((await listed.json()).result.tools).toHaveLength(15);
    const notified = await post({ jsonrpc: "2.0", method: "notifications/initialized" }, { Accept: "application/json" });
    expect(notified.status).toBe(202);
    expect(apiCalls.filter((call) => call === "GET /api/v1/me")).toHaveLength(1);
    const batch = await asJson(new Response("event: message\ndata: {\"id\":1}\n\nevent: message\ndata: {\"id\":2}\n\n", { headers: { "Content-Type": "text/event-stream" } }));
    expect(await batch.json()).toEqual([{ id: 1 }, { id: 2 }]);
    const ping = await post({ jsonrpc: "2.0", id: 2, method: "ping" });
    expect(ping.status).toBe(200);
  });

  test("moves a job to another stage with a note", async () => {
    const client = await connect(key);
    const created = await client.callTool({ name: "create_job", arguments: { title: "Designer", companyName: "Globex" } });
    const id = created.structuredContent.job.id;
    const moved = await client.callTool({ name: "set_job_status", arguments: { id, status: "applied", note: "Applied with the design resume" } });
    expect(moved.content[0].text).toBe(`Moved Designer at Globex to applied. id: ${id}`);
    const row = account.db.tables.jobs.find((job) => job._id === id);
    expect([row.status, row.notes]).toEqual(["applied", "Applied with the design resume"]);
    const wrong = await client.callTool({ name: "set_job_status", arguments: { id, status: "hired" } });
    expect(wrong.isError).toBe(true);
    await client.close();
  });

  test("adds, lists, reads and renames resumes", async () => {
    const client = await connect(key);
    const pdf = Buffer.from("%PDF-1.7\n% mcp resume\n%%EOF\n");
    const added = await client.callTool({
      name: "add_resume",
      arguments: { name: "Frontend 2026", file: { base64: pdf.toString("base64"), filename: "cv.pdf" }, text: "Ada Lovelace, frontend engineer" },
    });
    expect(added.isError).toBeFalsy();
    const id = added.structuredContent.resume.id;
    expect(added.content[0].text).toBe(`Added the resume Frontend 2026. id: ${id}`);
    const again = await client.callTool({ name: "add_resume", arguments: { name: "Copy", file: { base64: pdf.toString("base64") } } });
    expect(again.content[0].text).toContain("already in the Resume library as Frontend 2026");

    const listed = await client.callTool({ name: "list_resumes", arguments: {} });
    expect(listed.content[0].text).toBe(`1 resume, newest first:\n- Frontend 2026 (pdf, 1 KB, text saved) | id: ${id}`);
    const read = await client.callTool({ name: "get_resume", arguments: { id } });
    expect(read.content[0].text).toContain("text:\nAda Lovelace, frontend engineer");
    expect(read.content[0].text).toContain("download: https://files.example/");

    const renamed = await client.callTool({ name: "update_resume", arguments: { id, name: "Frontend 2027", text: null } });
    expect(renamed.content[0].text).toBe(`Updated the resume Frontend 2027. id: ${id}`);
    expect(renamed.structuredContent.resume.hasText).toBe(false);

    const upload = await client.callTool({ name: "start_resume_upload", arguments: {} });
    expect(upload.content[0].text).toContain("curl -X POST 'https://upload.example/");
    expect(upload.structuredContent.expiresInSeconds).toBe(3600);
    const both = await client.callTool({ name: "add_resume", arguments: { name: "x", fileId: "a", file: { base64: "AA" } } });
    expect(both.isError).toBe(true);
    const notResume = await client.callTool({ name: "add_resume", arguments: { name: "x", file: { base64: Buffer.from("hello").toString("base64") } } });
    expect(notResume.isError).toBe(true);
    expect(notResume.content[0].text).toContain("Send a resume file");
    await client.close();
  });

  test("creates, searches, reads and edits message templates", async () => {
    const client = await connect(key);
    const created = await client.callTool({
      name: "create_template",
      arguments: { title: "Thank you", subject: "After our call", body: "Hi [Name], thank you for the call.", tags: ["interview"] },
    });
    const id = created.structuredContent.template.id;
    expect(created.content[0].text).toBe(`Saved the template Thank you. id: ${id}`);
    expect(created.structuredContent.template.body).toBeUndefined();
    const listed = await client.callTool({ name: "list_templates", arguments: { query: "call", tags: ["interview"] } });
    expect(listed.content[0].text).toBe(`1 template, newest first:\n- Thank you | subject: After our call | tags: interview | id: ${id}`);
    const read = await client.callTool({ name: "get_template", arguments: { id } });
    expect(read.content[0].text).toContain("body:\nHi [Name], thank you for the call.");
    const edited = await client.callTool({ name: "update_template", arguments: { id, subject: null, body: "Hi [Name], thanks again." } });
    expect(edited.content[0].text).toBe(`Updated the template Thank you. id: ${id}`);
    expect(account.db.tables.email_templates[0].body).toBe("Hi [Name], thanks again.");
    expect(account.db.tables.email_templates[0].subject).toBeUndefined();
    await client.close();
  });

  test("reports API errors as tool errors the agent can read", async () => {
    const { key: writeOnly } = await createKey(account.ctx, "Writer", ["jobs:write"]);
    const client = await connect(writeOnly);
    const denied = await client.callTool({ name: "list_jobs", arguments: {} });
    expect(denied.isError).toBe(true);
    expect(denied.content[0].text).toContain("jobs:read");
    const noResumes = await client.callTool({ name: "add_resume", arguments: { name: "x", fileId: "_storage:1" } });
    expect(noResumes.content[0].text).toContain("resumes:write permission. Turn it on for this key in Mitos under Settings, API keys.");
    await client.close();
  });
});
