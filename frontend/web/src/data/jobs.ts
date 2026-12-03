import { queryOptions } from "@tanstack/react-query";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@orcascout/backend/api";
import type { Doc, Id } from "@orcascout/backend/dataModel";

export const stages = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "ghosted",
  "archived",
] as const;
export const stageName = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);
export type Job = Pick<
  Doc<"jobs">,
  "title" | "companyName" | "status" | "location" | "createdAt"
> & { id: string };
export type NewJob = Pick<Job, "title" | "companyName" | "location">;
export interface BoardStore {
  scope: string;
  list: () => Promise<Job[]>;
  create: (draft: NewJob) => Promise<void>;
  move: (id: string, status: string) => Promise<void>;
}
export const guest: BoardStore = {
  scope: "guest",
  list: async () => [],
  create: async () => {
    throw new Error("Choose a workspace first.");
  },
  move: async () => {
    throw new Error("Choose a workspace first.");
  },
};
const localKey = "orcascout.local-board.v1";
function localJobs(): Job[] {
  const raw = localStorage.getItem(localKey);
  if (raw === null) return [];
  const rows: unknown = JSON.parse(raw);
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (row) =>
        row &&
        typeof row.id === "string" &&
        typeof row.title === "string" &&
        typeof row.companyName === "string" &&
        typeof row.status === "string" &&
        typeof row.createdAt === "number" &&
        (row.location === undefined || typeof row.location === "string"),
    )
  ) {
    throw new Error("This browser’s local board could not be read.");
  }
  return rows;
}
export const local: BoardStore = {
  scope: "local",
  list: async () => localJobs(),
  async create(draft) {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
      n.toString(16),
    ).join("-");
    localStorage.setItem(
      localKey,
      JSON.stringify([
        { ...draft, id, status: "saved", createdAt: Date.now() },
        ...localJobs(),
      ]),
    );
  },
  async move(id, status) {
    const jobs = localJobs();
    if (!jobs.some((j) => j.id === id))
      throw new Error("This application is no longer available.");
    localStorage.setItem(
      localKey,
      JSON.stringify(jobs.map((j) => (j.id === id ? { ...j, status } : j))),
    );
  },
};
export function accountStore(
  sessionId: string,
  getToken: () => Promise<string | null>,
): BoardStore {
  async function client() {
    const token = await getToken();
    if (!token)
      throw new Error("Your account connection expired. Sign in again.");
    const convex = new ConvexHttpClient(import.meta.env.VITE_CONVEX_URL);
    convex.setAuth(token);
    return convex;
  }
  return {
    scope: "account:" + sessionId,
    async list() {
      const rows = await (await client()).query(api.jobs.list, {});
      return rows.map(
        ({ _id, title, companyName, status, location, createdAt }) => ({
          id: _id,
          title,
          companyName,
          status,
          location,
          createdAt,
        }),
      );
    },
    async create(draft) {
      const convex = await client();
      await convex.mutation(api.users.store, {});
      await convex.mutation(api.jobs.create, draft);
    },
    async move(id, status) {
      await (
        await client()
      ).mutation(api.jobs.updateStatus, { id: id as Id<"jobs">, status });
    },
  };
}
export const jobsOptions = (store: BoardStore) =>
  queryOptions({
    queryKey: ["jobs", store.scope],
    queryFn: store.list,
    staleTime: 20_000,
    retry: false,
  });
