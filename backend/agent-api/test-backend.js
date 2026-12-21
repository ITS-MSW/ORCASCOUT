// Test support: run Convex functions from backend/convex against an in-memory database.
import { getFunctionName } from "convex/server";
import * as agentApi from "../convex/agentApi";
import * as agentResumes from "../convex/agentResumes";
import * as agentTemplates from "../convex/agentTemplates";
import * as apiKeys from "../convex/apiKeys";
import { generateApiKey, hashApiKey, keyStart } from "./keys";

// A small in-memory stand-in for the Convex database, enough for these functions.
export function memoryDb() {
  const tables = {};
  let next = 0;
  const rows = (table) => (tables[table] ??= []);
  const find = (id) => Object.values(tables).flat().find((row) => row._id === id);
  const query = (table) => {
    const filters = [];
    let direction = "asc";
    const results = () => {
      const matched = rows(table).filter((row) => filters.every(([field, value]) => row[field] === value));
      return direction === "desc" ? [...matched].reverse() : matched;
    };
    const chain = {
      withIndex(_, build) {
        const q = { eq: (field, value) => (filters.push([field, value]), q), gte: () => q };
        build?.(q);
        return chain;
      },
      order(value) { direction = value; return chain; },
      take: async (n) => results().slice(0, n),
      collect: async () => results(),
      unique: async () => {
        const found = results();
        if (found.length > 1) throw new Error("unique() matched several rows");
        return found[0] ?? null;
      },
      async *[Symbol.asyncIterator]() { yield* results(); },
    };
    return chain;
  };
  const id = (args) => (args.length === 2 ? args[1] : args[0]);
  const normalizeId = (table, value) => (typeof value === "string" && value.startsWith(table + ":") ? value : null);
  return {
    tables,
    system: {
      get: async (...args) => rows("_storage").find((row) => row._id === id(args)) ?? null,
      normalizeId,
    },
    query,
    get: async (...args) => find(id(args)) ?? null,
    normalizeId,
    insert: async (table, fields) => {
      const row = { _id: `${table}:${++next}`, _creationTime: next, ...fields };
      rows(table).push(row);
      return row._id;
    },
    patch: async (...args) => {
      const row = find(args.length === 3 ? args[1] : args[0]);
      for (const [key, value] of Object.entries(args.at(-1))) {
        if (value === undefined) delete row[key];
        else row[key] = value;
      }
    },
    delete: async (...args) => {
      const target = id(args);
      for (const list of Object.values(tables)) {
        const index = list.findIndex((row) => row._id === target);
        if (index >= 0) list.splice(index, 1);
      }
    },
  };
}

/** File storage backed by the same database: files land in its _storage table, as in Convex. */
export function memoryStorage(db) {
  const blobs = new Map();
  let next = 0;
  const digest = async (blob) =>
    Buffer.from(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())).toString("base64");
  const store = async (blob) => {
    const id = `_storage:${++next}`;
    blobs.set(id, blob);
    db.tables._storage ??= [];
    db.tables._storage.push({ _id: id, _creationTime: next, size: blob.size, contentType: blob.type || undefined, sha256: await digest(blob) });
    return id;
  };
  return {
    blobs,
    store,
    get: async (id) => blobs.get(id) ?? null,
    getUrl: async (id) => (blobs.has(id) ? `https://files.example/${id}` : null),
    delete: async (id) => {
      blobs.delete(id);
      db.tables._storage = (db.tables._storage ?? []).filter((row) => row._id !== id);
    },
    generateUploadUrl: async () => `https://upload.example/${++next}`,
  };
}

// Route function references to their handlers, as the Convex runtime would.
const modules = { agentApi, agentResumes, agentTemplates, apiKeys };
export function backend(db, identity) {
  const run = (reference, args) => {
    const [module, name] = getFunctionName(reference).split(":");
    return modules[module][name]._handler(ctx, args);
  };
  const ctx = {
    db,
    storage: memoryStorage(db),
    auth: { getUserIdentity: async () => identity() },
    runQuery: run,
    runMutation: run,
    runAction: async () => { throw new Error("Imports are not exercised here."); },
  };
  return ctx;
}

export async function signedInUser() {
  const db = memoryDb();
  const userId = await db.insert("users", { name: "Ada", email: "ada@example.com", tokenIdentifier: "clerk|ada", createdAt: 1 });
  let identity = { tokenIdentifier: "clerk|ada" };
  const ctx = backend(db, () => identity);
  return { db, ctx, userId, signOut: () => (identity = null) };
}

/** Route HTTP requests to the agent API routes, as the Convex router would. */
export function agentRoutes(ctx) {
  const routes = {
    "GET /api/v1/me": agentApi.me,
    "GET /api/v1/jobs": agentApi.list,
    "POST /api/v1/jobs": agentApi.create,
    "POST /api/v1/jobs/import": agentApi.importFromListing,
    "GET /api/v1/resumes": agentResumes.list,
    "POST /api/v1/resumes": agentResumes.create,
    "POST /api/v1/resumes/upload-url": agentResumes.uploadUrl,
    "GET /api/v1/templates": agentTemplates.list,
    "POST /api/v1/templates": agentTemplates.create,
  };
  // Prefix routes, as in backend/convex/http.ts.
  const prefixes = {
    "GET /api/v1/jobs/": agentApi.getOne,
    "PATCH /api/v1/jobs/": agentApi.update,
    "GET /api/v1/resumes/": agentResumes.getOne,
    "PATCH /api/v1/resumes/": agentResumes.update,
    "GET /api/v1/templates/": agentTemplates.getOne,
    "PATCH /api/v1/templates/": agentTemplates.update,
  };
  return (request) => {
    const { pathname } = new URL(request.url);
    const route =
      routes[`${request.method} ${pathname}`] ??
      Object.entries(prefixes).find(([prefix]) => `${request.method} ${pathname}`.startsWith(prefix))?.[1];
    return route ? route._handler(ctx, request) : new Response("No matching routes found", { status: 404 });
  };
}

export const allScopes = ["jobs:read", "jobs:write", "resumes:read", "resumes:write", "templates:read", "templates:write"];

export async function createKey(ctx, name = "Grok bot", scopes = ["jobs:read", "jobs:write"]) {
  const key = generateApiKey();
  const id = await apiKeys.store._handler(ctx, { name, scopes, hash: await hashApiKey(key), start: keyStart(key) });
  return { id, key };
}

