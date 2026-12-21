// Shared readers for the JSON bodies agents send to the HTTP API. Each throws InputError
// with a message an agent can act on; parse() turns that into a Parsed result.

export const tagLimits = { count: 20, length: 40 } as const;

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

export class InputError extends Error {}

export function record(body: unknown, allowed: readonly string[]) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new InputError("Send a JSON object.");
  const fields = body as Record<string, unknown>;
  const unknown = Object.keys(fields).filter((key) => !allowed.includes(key));
  if (unknown.length)
    throw new InputError(`Unknown field ${unknown.join(", ")}. Allowed fields: ${allowed.join(", ")}.`);
  return fields;
}

export function text(fields: Record<string, unknown>, name: string, max: number, required = false) {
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

export function parse<T>(read: () => T): Parsed<T> {
  try {
    return { ok: true, value: read() };
  } catch (error) {
    if (error instanceof InputError) return { ok: false, message: error.message };
    throw error;
  }
}

export function tagList(fields: Record<string, unknown>) {
  if (fields.tags === undefined || fields.tags === null) return;
  if (!Array.isArray(fields.tags) || fields.tags.some((tag) => typeof tag !== "string"))
    throw new InputError("tags must be an array of strings.");
  const tags = [...new Set((fields.tags as string[]).map((tag) => tag.trim()).filter(Boolean))];
  if (tags.length > tagLimits.count) throw new InputError(`Send at most ${tagLimits.count} tags.`);
  if (tags.some((tag) => tag.length > tagLimits.length))
    throw new InputError(`Each tag must be at most ${tagLimits.length} characters.`);
  return tags;
}
