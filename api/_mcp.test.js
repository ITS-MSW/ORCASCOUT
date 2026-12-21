import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { agentRoutes, createKey, signedInUser } from "../backend/agent-api/test-backend.js";
import { stages as backendStages, arrangements as backendArrangements } from "../backend/job-stages";
import { limits } from "../backend/agent-api/job-input";
import { apiOrigin, arrangements, forgetCheckedKeys, handle, stages } from "./mcp";

// A real MCP client talks to the MCP function, which calls the agent HTTP API
// routes from backend/convex/agentApi.ts backed by an in-memory database.
let mitos, mcp, account, key;
const apiCalls = [];

beforeAll(async () => {
  account = await signedInUser();
  ({ key } = await createKey(account.ctx, "Claude"));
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
    expect(tools.map((tool) => tool.name).sort()).toEqual(["create_job", "get_job", "import_job_from_url", "list_jobs", "update_job"]);
    const byName = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
    expect(byName.list_jobs.annotations.readOnlyHint).toBe(true);
    expect(byName.get_job.annotations.readOnlyHint).toBe(true);
    expect(byName.update_job.annotations.destructiveHint).toBe(true);
    expect(byName.import_job_from_url.inputSchema.anyOf).toEqual([{ required: ["url"] }, { required: ["text"] }]);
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
    expect(await first.text()).toContain('"listChanged":false');
    expect((await post(initialize, { Accept: "*/*" })).status).toBe(200);
    expect(apiCalls.filter((call) => call === "GET /api/v1/me")).toHaveLength(1);
    const ping = await post({ jsonrpc: "2.0", id: 2, method: "ping" });
    expect(ping.status).toBe(200);
  });

  test("reports API errors as tool errors the agent can read", async () => {
    const { key: writeOnly } = await createKey(account.ctx, "Writer", ["jobs:write"]);
    const client = await connect(writeOnly);
    const denied = await client.callTool({ name: "list_jobs", arguments: {} });
    expect(denied.isError).toBe(true);
    expect(denied.content[0].text).toContain("jobs:read");
    await client.close();
  });
});
