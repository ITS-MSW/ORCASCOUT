import { api } from "@orcascout/backend/api";
import { queryOptions } from "@tanstack/react-query";
import type { Id } from "@orcascout/backend/dataModel";
import { beforeBrowserRead } from "../lib/browser-workspace";
import type { BoardStore } from "./jobs";
import { accountClient, browserId, readBrowserData, usesLibraryFixtures, writeBrowserData } from "./library-account";

export type ApiKeyScope = "jobs:read" | "jobs:write";
export type ApiKey = {
  id: string;
  name: string;
  start: string;
  scopes: string[];
  createdAt: number;
  lastUsedAt?: number;
};

const fixtureKey = "api-keys.v1";

export const apiKeysOptions = (store: BoardStore) =>
  queryOptions({
    queryKey: ["api-keys", store.scope],
    queryFn: async (): Promise<ApiKey[]> => {
      if (usesLibraryFixtures(store)) {
        await beforeBrowserRead();
        return readBrowserData<ApiKey[]>(fixtureKey, []);
      }
      return (await accountClient(store)).query(api.apiKeys.list, {});
    },
    staleTime: 20_000,
    retry: false,
  });

/** Create a key and return its secret, which the backend never shows again. */
export async function createApiKey(store: BoardStore, name: string, scopes: ApiKeyScope[]) {
  if (!name.trim()) throw new Error("Name the key.");
  if (usesLibraryFixtures(store)) {
    const key = "mitos_" + browserId().replaceAll("-", "").padEnd(43, "0").slice(0, 43);
    const rows = readBrowserData<ApiKey[]>(fixtureKey, []);
    writeBrowserData(fixtureKey, [
      { id: browserId(), name: name.trim(), start: key.slice(0, 10), scopes, createdAt: Date.now() },
      ...rows,
    ]);
    return key;
  }
  const created = await (await accountClient(store)).action(api.apiKeys.create, { name, scopes });
  return created.key;
}

export async function revokeApiKey(store: BoardStore, id: string) {
  if (usesLibraryFixtures(store))
    return writeBrowserData(fixtureKey, readBrowserData<ApiKey[]>(fixtureKey, []).filter((row) => row.id !== id));
  await (await accountClient(store)).mutation(api.apiKeys.revoke, { id: id as Id<"api_keys"> });
}

/** Where agents connect. The MCP server runs beside the app; the HTTP API runs on Convex. */
export function agentEndpoints() {
  const cloud = String(import.meta.env.VITE_CONVEX_URL ?? "");
  return {
    mcp: new URL("/api/mcp", window.location.origin).href,
    http: cloud ? cloud.replace(/\/+$/, "").replace(/\.convex\.cloud$/, ".convex.site") + "/api/v1" : "",
  };
}
