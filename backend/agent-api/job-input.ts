// Validates job payloads that agents send to the HTTP API.
// The MCP server mirrors these limits in its tool schemas.

import { normalizeCompanyWebsite } from "../company-website";
import { maxPostingLength } from "../job-import/text";
import { maxCopiedUrlLength } from "../job-import/source";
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

export function parseJobInput(body: unknown): Parsed<JobInput> {
  return parse(() => {
    const fields = record(body, jobFields);
    let companyWebsite: string | undefined;
    const website = text(fields, "companyWebsite", limits.url);
    try {
      companyWebsite = normalizeCompanyWebsite(website);
    } catch {
      throw new InputError("companyWebsite must be a company domain such as stripe.com.");
    }
    const remote = text(fields, "remoteType", limits.field);
    const remoteType = arrangementKey(remote);
    if (remote && !remoteType)
      throw new InputError(`remoteType must be one of ${Object.keys(arrangements).join(", ")}.`);
    let tags: string[] | undefined;
    if (fields.tags !== undefined && fields.tags !== null) {
      if (!Array.isArray(fields.tags) || fields.tags.some((tag) => typeof tag !== "string"))
        throw new InputError("tags must be an array of strings.");
      tags = [...new Set((fields.tags as string[]).map((tag) => tag.trim()).filter(Boolean))];
      if (tags.length > limits.tags) throw new InputError(`Send at most ${limits.tags} tags.`);
      if (tags.some((tag) => tag.length > limits.tag))
        throw new InputError(`Each tag must be at most ${limits.tag} characters.`);
    }
    return {
      title: text(fields, "title", limits.field, true)!,
      companyName: text(fields, "companyName", limits.field, true)!,
      companyWebsite,
      url: webUrl(fields, "url", limits.url),
      location: text(fields, "location", limits.field),
      salary: text(fields, "salary", limits.field),
      remoteType,
      notes: text(fields, "notes", limits.notes),
      tags,
      status: status(fields),
    };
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

export function parseListQuery(params: URLSearchParams): Parsed<{ status?: Stage; limit: number }> {
  return parse(() => {
    const value = params.get("status");
    const statusValue = value === null || value === "" ? undefined : status({ status: value });
    const raw = params.get("limit");
    const limit = raw === null || raw === "" ? limits.listDefault : Number(raw);
    if (!Number.isInteger(limit) || limit < 1 || limit > limits.listMax)
      throw new InputError(`limit must be a whole number from 1 to ${limits.listMax}.`);
    return { status: statusValue, limit };
  });
}

/** Compare listing links loosely so a bot that retries does not save the same job twice. */
export function sameListing(a: string | undefined, b: string | undefined) {
  if (!a || !b) return false;
  const key = (value: string) => {
    try {
      const url = new URL(value);
      url.hash = "";
      return (url.host.replace(/^www\./, "") + url.pathname.replace(/\/+$/, "") + url.search).toLowerCase();
    } catch {
      return value.trim().toLowerCase();
    }
  };
  return key(a) === key(b);
}
