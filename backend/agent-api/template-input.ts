// Validates the message templates that agents send to the HTTP API. Templates are the
// reusable messages in the Templates library: a title, an optional subject, a body and tags.

import { InputError, parse, record, tagList, text, type Parsed } from "./input";

export const templateLimits = {
  title: 200,
  subject: 300,
  body: 20_000,
  listDefault: 50,
  listMax: 200,
} as const;

export interface TemplateInput {
  title: string;
  subject?: string;
  body: string;
  tags: string[];
}

export interface TemplateUpdate {
  title?: string;
  subject?: string | null;
  body?: string;
  tags?: string[];
}

export interface TemplateListQuery {
  q?: string;
  tags: string[];
  limit: number;
  fields: "summary" | "full";
}

const fields = ["title", "subject", "body", "tags"] as const;

export function parseTemplateInput(body: unknown): Parsed<TemplateInput> {
  return parse(() => {
    const input = record(body, fields);
    return {
      title: text(input, "title", templateLimits.title, true)!,
      subject: text(input, "subject", templateLimits.subject),
      body: text(input, "body", templateLimits.body, true)!,
      tags: tagList(input) ?? [],
    };
  });
}

/** Only fields that are present change. `null` or "" clears the subject. */
export function parseTemplateUpdate(body: unknown): Parsed<TemplateUpdate> {
  return parse(() => {
    const input = record(body, fields);
    const update: TemplateUpdate = {};
    if ("title" in input) update.title = text(input, "title", templateLimits.title, true)!;
    if ("subject" in input) update.subject = text(input, "subject", templateLimits.subject) ?? null;
    if ("body" in input) update.body = text(input, "body", templateLimits.body, true)!;
    if ("tags" in input) update.tags = input.tags === null ? [] : tagList(input)!;
    if (!Object.keys(update).length) throw new InputError(`Send at least one field to change: ${fields.join(", ")}.`);
    return update;
  });
}

export function parseTemplateListQuery(params: URLSearchParams): Parsed<TemplateListQuery> {
  return parse(() => {
    const raw = params.get("limit");
    const limit = raw === null || raw === "" ? templateLimits.listDefault : Number(raw);
    if (!Number.isInteger(limit) || limit < 1 || limit > templateLimits.listMax)
      throw new InputError(`limit must be a whole number from 1 to ${templateLimits.listMax}.`);
    const q = params.get("q")?.trim() || undefined;
    if (q && q.length > templateLimits.title) throw new InputError(`q must be at most ${templateLimits.title} characters.`);
    const tags = tagList({ tags: params.getAll("tag") }) ?? [];
    const view = params.get("fields") || "full";
    if (view !== "summary" && view !== "full") throw new InputError("fields must be summary or full.");
    return { ...(q ? { q } : {}), tags, limit, fields: view };
  });
}

/** The same match as the Templates library: every word in the title, subject or body, and any selected tag. */
export function matchesTemplate(template: { title: string; subject?: string; body: string; tags?: string[] }, q?: string, tags: string[] = []) {
  const haystack = [template.title, template.subject ?? "", template.body].join("\n").toLowerCase();
  const words = q?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  return words.every((word) => haystack.includes(word)) && (!tags.length || tags.some((tag) => template.tags?.includes(tag)));
}
