import { beforeBrowserRead, browserKey } from "../lib/browser-workspace";
import { queryOptions } from "@tanstack/react-query";
import { ConvexHttpClient } from "convex/browser";
import { normalizeCompanyWebsite } from "@orcascout/backend/company-website";
import { api } from "@orcascout/backend/api";
import type { Doc, Id } from "@orcascout/backend/dataModel";
import { stages } from "@orcascout/backend/job-stages";

export { stages };
export const stageName = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);
export type Job = Pick<
  Doc<"jobs">,
  "title" | "companyName" | "companyWebsite" | "status" | "location" | "createdAt" | "url" | "salary" | "remoteType" | "notes"
> & Partial<Pick<Doc<"jobs">, "updatedAt" | "appliedAt" | "source">> & { id: string; contactId?: string; emailDbCompanyId?: string; cvVersionId?: string };
/** A job's editable fields. cvVersionId is the resume sent: "" takes it off, and left out it stays as it is. */
export type NewJob = Pick<Job, "title" | "companyName" | "companyWebsite" | "location" | "url" | "salary" | "remoteType" | "notes" | "cvVersionId">;
export type DirectoryLink = { kind: "contact" | "company"; id: string };
export interface BoardStore {
  scope: string;
  client?: () => Promise<ConvexHttpClient>;
  list: () => Promise<Job[]>;
  create: (draft: NewJob) => Promise<void>;
  update: (id: string, draft: NewJob) => Promise<void>;
  remove: (id: string) => Promise<void>;
  link: (id: string, target: DirectoryLink | null) => Promise<void>;
  move: (id: string, status: string) => Promise<void>;
}
export const guest: BoardStore = {
  scope: "guest",
  list: async () => [],
  create: signInRequired,
  update: signInRequired,
  remove: signInRequired,
  link: signInRequired,
  move: signInRequired,
};
async function signInRequired(): Promise<never> {
  throw new Error("Sign in to change applications.");
}
const localKey = browserKey("orcascout.local-board.v1");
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
        (row.companyWebsite === undefined || typeof row.companyWebsite === "string") &&
        (row.location === undefined || typeof row.location === "string"),
    )
  ) {
    throw new Error("Could not load your jobs. Reload the page and try again.");
  }
  return rows;
}
function changeLocalJob(id: string, change: (job: Job) => Job | null) {
  const jobs = localJobs();
  if (!jobs.some(job => job.id === id)) throw new Error("Application unavailable.");
  const updated = jobs.flatMap(job => job.id === id ? change(job) ?? [] : job);
  localStorage.setItem(localKey, JSON.stringify(updated));
}
export function unlinkLocalDirectoryEntry(kind: DirectoryLink["kind"], id: string) {
  const field = kind === "contact" ? "contactId" : "emailDbCompanyId";
  const jobs = localJobs();
  if (jobs.some(job => job[field] === id)) {
    localStorage.setItem(localKey, JSON.stringify(jobs.map(job => job[field] === id ? {...job, [field]: undefined} : job)));
  }
}
/** Take a deleted browser resume off the jobs that name it, as the backend does for account resumes. */
export function unlinkLocalResume(cvVersionId: string) {
  const jobs = localJobs();
  if (jobs.some(job => job.cvVersionId === cvVersionId)) {
    localStorage.setItem(localKey, JSON.stringify(jobs.map(job => job.cvVersionId === cvVersionId ? {...job, cvVersionId: undefined} : job)));
  }
}
export const local: BoardStore = {
  scope: "local",
  async list() {
    await beforeBrowserRead();
    return localJobs();
  },
  async create(draft) {
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
      n.toString(16),
    ).join("-");
    localStorage.setItem(
      localKey,
      JSON.stringify([
        { ...draft, cvVersionId: draft.cvVersionId || undefined, companyWebsite: normalizeCompanyWebsite(draft.companyWebsite), id, status: "saved", createdAt: Date.now() },
        ...localJobs(),
      ]),
    );
  },
  async move(id, status) {
    changeLocalJob(id, job => ({...job, status, updatedAt: Date.now()}));
  },
  async update(id, draft) {
    const { companyWebsite, cvVersionId, ...fields } = draft;
    changeLocalJob(id, job => ({
      ...job, ...fields, updatedAt: Date.now(),
      companyWebsite: companyWebsite === undefined ? job.companyWebsite : normalizeCompanyWebsite(companyWebsite),
      cvVersionId: cvVersionId === undefined ? job.cvVersionId : cvVersionId || undefined,
    }));
  },
  async remove(id) {
    changeLocalJob(id, () => null);
  },
  async link(id, target) {
    if (target) {
      const { localDirectory } = await import("./directory");
      const directory = localDirectory();
      const entries = target.kind === "contact" ? directory.contacts : directory.companies;
      if (!entries.some(entry => entry.id === target.id)) {
        throw new Error("Directory entry unavailable.");
      }
    }
    changeLocalJob(id, job => ({
      ...job,
      contactId: target?.kind === "contact" ? target.id : undefined,
      emailDbCompanyId: target?.kind === "company" ? target.id : undefined,
    }));
  },
};
export function accountStore(
  sessionId: string,
  getToken: () => Promise<string | null>,
): BoardStore {
  let enrolled = false;
  let enrollment: Promise<unknown> | undefined;
  async function authenticatedClient() {
    const token = await getToken();
    if (!token)
      throw new Error("Your account connection expired. Sign in again.");
    const convex = new ConvexHttpClient(import.meta.env.VITE_CONVEX_URL);
    convex.setAuth(token);
    return convex;
  }
  async function client() {
    const convex = await authenticatedClient();
    if (enrolled) return convex;
    enrollment ??= convex.mutation(api.users.store, {}).then(() => { enrolled = true; }).finally(() => { enrollment = undefined; });
    await enrollment;
    // A different session may have become active during enrollment.
    return authenticatedClient();
  }
  return {
    scope: "account:" + sessionId,
    client,
    async list() {
      const rows = await (await client()).query(api.jobs.list, {});
      return rows.map(({_id, title, companyName, companyWebsite, status, location, createdAt, updatedAt, appliedAt, source, url, salary, notes, remoteType, contactId, emailDbCompanyId, cvVersionId}) =>
        ({id: _id, title, companyName, companyWebsite, status, location, createdAt, updatedAt, appliedAt, source, url, salary, notes, remoteType, contactId, emailDbCompanyId, cvVersionId}));
    },
    async create({ cvVersionId, ...draft }) {
      const convex = await client();
      await convex.mutation(api.jobs.create, { ...draft, cvVersionId: (cvVersionId || undefined) as Id<"cv_versions"> | undefined });
    },
    async update(id, { cvVersionId, ...draft }) {
      await (await client()).mutation(api.jobs.update, {
        id: id as Id<"jobs">, ...draft,
        // Left out, the resume stays as it is; "" takes it off.
        ...(cvVersionId === undefined ? {} : { cvVersionId: (cvVersionId || null) as Id<"cv_versions"> | null }),
      });
    },
    async remove(id) {
      await (await client()).mutation(api.jobs.remove, {id: id as Id<"jobs">});
    },
    async link(id, target) {
      const convex = await client();
      const jobId = id as Id<"jobs">;
      if (!target) await convex.mutation(api.jobs.unlinkDirectoryEntry, {jobId});
      else if (target.kind === "contact") await convex.mutation(api.jobs.linkContact, {jobId, contactId: target.id as Id<"contacts">});
      else await convex.mutation(api.jobs.linkCompany, {jobId, companyId: target.id as Id<"companies">});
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
