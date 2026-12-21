import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { agentRoutes, createKey, signedInUser } from "../backend/agent-api/test-backend.js";
import { stages as backendStages, arrangements as backendArrangements } from "../backend/job-stages";
import { limits } from "../backend/agent-api/job-input";
import { apiOrigin, arrangements, handle, stages } from "./mcp";

// A real MCP client talks to the MCP function, which calls the agent HTTP API
// routes from backend/convex/agentApi.ts backed by an in-memory database.
let mitos, mcp, account, key;

beforeAll(async () => {
  account = await signedInUser();
  ({ key } = await createKey(account.ctx, "Claude"));
  mitos = Bun.serve({ port: 0, fetch: agentRoutes(account.ctx) });
  process.env.MITOS_API_URL = mitos.url.origin;
  mcp = Bun.serve({ port: 0, fetch: handle });
});

afterAll(() => {
  mitos?.stop(true);
  mcp?.stop(true);
});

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

  test("lists its tools and saves, dedupes and lists jobs", async () => {
    const client = await connect(key);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(["create_job", "import_job_from_url", "list_jobs"]);
    expect(tools.find((tool) => tool.name === "list_jobs").annotations.readOnlyHint).toBe(true);

    const created = await client.callTool({
      name: "create_job",
      arguments: { title: "Staff engineer", companyName: "Initech", url: "https://initech.example/jobs/7", status: "applied", remoteType: "hybrid" },
    });
    expect(created.isError).toBeFalsy();
    expect(created.content[0].text).toStartWith("Saved Staff engineer at Initech (applied) to the board.");
    expect(created.structuredContent).toMatchObject({ created: true, job: { companyName: "Initech", remoteType: "hybrid" } });

    const again = await client.callTool({
      name: "create_job",
      arguments: { title: "Staff engineer", companyName: "Initech", url: "https://initech.example/jobs/7" },
    });
    expect(again.content[0].text).toContain("already on the board");
    expect(account.db.tables.jobs).toHaveLength(1);

    const listed = await client.callTool({ name: "list_jobs", arguments: { status: "applied" } });
    expect(listed.content[0].text).toStartWith("- Staff engineer at Initech (applied)");
    expect(listed.structuredContent.jobs).toHaveLength(1);
    await client.close();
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
