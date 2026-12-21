// Response helpers shared by the agent HTTP routes.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, X-API-Key",
  "Access-Control-Max-Age": "86400",
};

export const maxBodyBytes = 64 * 1024;

export type ErrorCode =
  | "unauthorized"
  | "forbidden"
  | "rate_limited"
  | "invalid_request"
  | "not_found"
  | "payload_too_large"
  | "unsupported_media_type"
  | "import_failed"
  | "incomplete_import"
  | "internal_error";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders, ...headers },
  });
}

export function failure(status: number, code: ErrorCode, message: string, headers: Record<string, string> = {}, details?: unknown) {
  return json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, status, headers);
}

export const preflight = () => new Response(null, { status: 204, headers: corsHeaders });

const size = (bytes: number) => (bytes >= 1024 * 1024 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} KB`);

/** Read a JSON body, bounded in size (64 KB unless a route allows more). */
export async function readJson(
  request: Request,
  max = maxBodyBytes,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const tooLarge = () => ({ ok: false as const, response: failure(413, "payload_too_large", `Send at most ${size(max)}.`) });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > max) return tooLarge();
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > max) return tooLarge();
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return { ok: false, response: failure(400, "invalid_request", "Send a JSON body with Content-Type: application/json.") };
  }
}

/** The record id at the end of a path such as /api/v1/jobs/<id>, when it looks like one. */
export function pathId(request: Request, prefix: string) {
  let id: string;
  try {
    id = decodeURIComponent(new URL(request.url).pathname.slice(prefix.length));
  } catch {
    return;
  }
  return /^[A-Za-z0-9_:-]{1,64}$/.test(id) ? id : undefined;
}
