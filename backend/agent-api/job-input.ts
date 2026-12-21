// Validates job payloads that agents send to the HTTP API.
// The MCP server mirrors these limits in its tool schemas.

import { normalizeCompanyWebsite } from "../company-website";
import { maxPostingLength } from "../job-import/text";
import { maxCopiedUrlLength, postingSource } from "../job-import/source";
import { arrangementKey, arrangements, isStage, stages, type Arrangement, type Stage } from "../job-stages";

export const limits = {
  field: 200,
  url: 2048,
  notes: maxPostingLength,
  tags: 20,
  tag: 40,
  importUrl: maxCopiedUrlLength,
  importText: maxPostingLength,
  listDefault: 50,
  listMax: 200,
} as const;

export interface JobInput {
  title: string;
  companyName: string;
  companyWebsite?: string;
  url?: string;
  location?: string;
  salary?: string;
  remoteType?: Arrangement;
  notes?: string;
  tags?: string[];
  status: Stage;
}

/** Changes to a saved job. `null` clears an optional field; `appendNotes` adds to the end of the notes. */
export interface JobUpdate {
  title?: string;
  companyName?: string;
  companyWebsite?: string | null;
  url?: string | null;
  location?: string | null;
  salary?: string | null;
  remoteType?: Arrangement | null;
  notes?: string | null;
  appendNotes?: string;
  tags?: string[];
  status?: Stage;
}

export interface ListQuery {
  status?: Stage;
  limit: number;
  q?: string;
  fields: "summary" | "full";
}

export interface ImportInput {
  url?: string;
  text?: string;
  status: Stage;
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export class InputError extends Error {}

const jobFields = [
  "title", "companyName", "companyWebsite", "url", "location", "salary", "remoteType", "notes", "tags", "status",
] as const;
const importFields = ["url", "text", "status"] as const;
const updateFields = [...jobFields, "appendNotes"] as const;

function record(body: unknown, allowed: readonly string[]) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new InputError("Send a JSON object.");
  const fields = body as Record<string, unknown>;
  const unknown = Object.keys(fields).filter((key) => !allowed.includes(key));
  if (unknown.length)
    throw new InputError(`Unknown field ${unknown.join(", ")}. Allowed fields: ${allowed.join(", ")}.`);
  return fields;
}

function text(fields: Record<string, unknown>, name: string, max: number, required = false) {
  const value = fields[name];
  if (value === undefined || value === null) {
    if (required) throw new InputError(`${name} is required.`);
    return;
  }
  if (typeof value !== "string") throw new InputError(`${name} must be a string.`);
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new InputError(`${name} is required.`);
    return;
  }
  if (trimmed.length > max) throw new InputError(`${name} must be at most ${max} characters.`);
  return trimmed;
}

function webUrl(fields: Record<string, unknown>, name: string, max: number) {
  const value = text(fields, name, max);
  if (value === undefined) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    // Reported below.
  }
  throw new InputError(`${name} must be an http or https URL.`);
}

function status(fields: Record<string, unknown>): Stage {
  const value = fields.status;
  if (value === undefined || value === null) return "saved";
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : value;
  if (!isStage(normalized)) throw new InputError(`status must be one of ${stages.join(", ")}.`);
  return normalized;
}

function parse<T>(read: () => T): Parsed<T> {
  try {
    return { ok: true, value: read() };
  } catch (error) {
    if (error instanceof InputError) return { ok: false, message: error.message };
    throw error;
  }
}

function listingUrl(fields: Record<string, unknown>) {
  const url = webUrl(fields, "url", limits.url);
  return url === undefined ? undefined : cleanListingUrl(url);
}

function website(fields: Record<string, unknown>) {
  const value = text(fields, "companyWebsite", limits.url);
  try {
    return normalizeCompanyWebsite(value);
  } catch {
    throw new InputError("companyWebsite must be a company domain such as stripe.com.");
  }
}

function arrangement(fields: Record<string, unknown>) {
  const remote = text(fields, "remoteType", limits.field);
  const remoteType = arrangementKey(remote);
  if (remote && !remoteType)
    throw new InputError(`remoteType must be one of ${Object.keys(arrangements).join(", ")}.`);
  return remoteType;
}

function tagList(fields: Record<string, unknown>) {
  if (fields.tags === undefined || fields.tags === null) return;
  if (!Array.isArray(fields.tags) || fields.tags.some((tag) => typeof tag !== "string"))
    throw new InputError("tags must be an array of strings.");
  const tags = [...new Set((fields.tags as string[]).map((tag) => tag.trim()).filter(Boolean))];
  if (tags.length > limits.tags) throw new InputError(`Send at most ${limits.tags} tags.`);
  if (tags.some((tag) => tag.length > limits.tag))
    throw new InputError(`Each tag must be at most ${limits.tag} characters.`);
  return tags;
}

export function parseJobInput(body: unknown): Parsed<JobInput> {
  return parse(() => {
    const fields = record(body, jobFields);
    return {
      title: text(fields, "title", limits.field, true)!,
      companyName: text(fields, "companyName", limits.field, true)!,
      companyWebsite: website(fields),
      url: listingUrl(fields),
      location: text(fields, "location", limits.field),
      salary: text(fields, "salary", limits.field),
      remoteType: arrangement(fields),
      notes: text(fields, "notes", limits.notes),
      tags: tagList(fields),
      status: status(fields),
    };
  });
}

/** Read a partial update. Only fields that are present change; `null` or "" clears an optional one. */
export function parseJobUpdate(body: unknown): Parsed<JobUpdate> {
  return parse(() => {
    const fields = record(body, updateFields);
    const present = (name: string) => name in fields;
    const cleared = (name: string) => fields[name] === null || (typeof fields[name] === "string" && !(fields[name] as string).trim());
    const update: JobUpdate = {};
    for (const name of ["title", "companyName"] as const)
      if (present(name)) update[name] = text(fields, name, limits.field, true)!;
    if (present("companyWebsite")) update.companyWebsite = cleared("companyWebsite") ? null : website(fields)!;
    if (present("url")) update.url = cleared("url") ? null : listingUrl(fields)!;
    for (const name of ["location", "salary"] as const)
      if (present(name)) update[name] = cleared(name) ? null : text(fields, name, limits.field)!;
    if (present("remoteType")) update.remoteType = cleared("remoteType") ? null : arrangement(fields)!;
    if (present("notes")) update.notes = cleared("notes") ? null : text(fields, "notes", limits.notes)!;
    if (present("appendNotes")) {
      const extra = text(fields, "appendNotes", limits.notes, true)!;
      if (update.notes !== undefined) throw new InputError("Send notes or appendNotes, not both.");
      update.appendNotes = extra;
    }
    if (present("tags")) update.tags = fields.tags === null ? [] : tagList(fields)!;
    if (present("status")) {
      if (fields.status === null) throw new InputError("status can't be cleared. Send a board stage.");
      update.status = status(fields);
    }
    if (!Object.keys(update).length)
      throw new InputError(`Send at least one field to change: ${updateFields.join(", ")}.`);
    return update;
  });
}

export function parseImportInput(body: unknown): Parsed<ImportInput> {
  return parse(() => {
    const fields = record(body, importFields);
    const url = webUrl(fields, "url", limits.importUrl);
    const posting = text(fields, "text", limits.importText);
    if (!url && !posting) throw new InputError("Send url, text or both.");
    return { url, text: posting, status: status(fields) };
  });
}

export function parseListQuery(params: URLSearchParams): Parsed<ListQuery> {
  return parse(() => {
    const value = params.get("status");
    const statusValue = value === null || value === "" ? undefined : status({ status: value });
    const raw = params.get("limit");
    const limit = raw === null || raw === "" ? limits.listDefault : Number(raw);
    if (!Number.isInteger(limit) || limit < 1 || limit > limits.listMax)
      throw new InputError(`limit must be a whole number from 1 to ${limits.listMax}.`);
    const q = params.get("q")?.trim() || undefined;
    if (q && q.length > limits.field) throw new InputError(`q must be at most ${limits.field} characters.`);
    const fields = params.get("fields") || "full";
    if (fields !== "summary" && fields !== "full") throw new InputError("fields must be summary or full.");
    return { status: statusValue, limit, ...(q ? { q } : {}), fields };
  });
}

/** Whether a job matches a free-text search over its role, company, location and tags. */
export function matchesSearch(
  job: { title: string; companyName: string; location?: string; tags?: string[] },
  q: string,
) {
  const haystack = [job.title, job.companyName, job.location ?? "", ...(job.tags ?? [])].join("\n").toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

// Query parameters that only say where a click came from. They never pick a different job.
const trackingParams = new Set([
  "trk", "trkinfo", "trackingid", "refid", "ref", "ref_src", "referer", "referrer", "src", "source",
  "gclid", "gbraid", "wbraid", "fbclid", "msclkid", "dclid", "yclid", "twclid", "li_fat_id", "igshid",
  "mc_cid", "mc_eid", "mkt_tok", "_hsenc", "_hsmi", "lipi", "gh_src", "lever-source", "lever-origin",
]);
const isTracking = (name: string) => {
  const key = name.toLowerCase();
  return trackingParams.has(key) || key.startsWith("utm_") || key.startsWith("trk_") || key.startsWith("pk_");
};

/**
 * The listing link to store: known job boards collapse to their canonical job page
 * (a LinkedIn search link with currentJobId becomes /jobs/view/<id>/), and tracking
 * parameters and fragments are dropped everywhere else.
 */
export function cleanListingUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value.trim();
  }
  const known = postingSource(url.href);
  if (known && known.kind !== "page" && known.kind !== "lever") return known.listing;
  url.hash = "";
  for (const name of [...url.searchParams.keys()]) if (isTracking(name)) url.searchParams.delete(name);
  url.searchParams.sort();
  return url.href;
}

/** One key per job posting: host without www, no trailing slash, no tracking, sorted query, any case. */
export function listingKey(value: string) {
  const cleaned = cleanListingUrl(value);
  try {
    const url = new URL(cleaned);
    const query = url.search === "?" ? "" : url.search;
    return (url.host.replace(/^www\./, "") + url.pathname.replace(/\/+$/, "") + query).toLowerCase();
  } catch {
    return cleaned.toLowerCase();
  }
}

/** Compare listing links loosely so a bot that retries does not save the same job twice. Works on rows saved before links were cleaned. */
export function sameListing(a: string | undefined, b: string | undefined) {
  if (!a || !b) return false;
  return listingKey(a) === listingKey(b);
}
