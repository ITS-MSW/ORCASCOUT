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

/** Read a JSON body, bounded in size. */
export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBodyBytes)
    return { ok: false, response: failure(413, "payload_too_large", "Send at most 64 KB.") };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBodyBytes)
    return { ok: false, response: failure(413, "payload_too_large", "Send at most 64 KB.") };
  try {
    return { ok: true, body: JSON.parse(raw) };
  } catch {
    return { ok: false, response: failure(400, "invalid_request", "Send a JSON body with Content-Type: application/json.") };
  }
}
