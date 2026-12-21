// Personal API keys let a user's own agents and bots act on their account.
// Only the SHA-256 hash of a key is stored; the plain key is shown once.

export const keyPrefix = "mitos_";
export const scopes = [
  "jobs:read", "jobs:write", "resumes:read", "resumes:write", "templates:read", "templates:write",
] as const;
export type Scope = (typeof scopes)[number];

export const isScope = (value: unknown): value is Scope =>
  typeof value === "string" && (scopes as readonly string[]).includes(value);

const secretBytes = 32;
const pattern = /^mitos_[A-Za-z0-9_-]{43}$/;

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A new key: the prefix and 256 bits from a cryptographically secure source. */
export function generateApiKey() {
  return keyPrefix + base64Url(crypto.getRandomValues(new Uint8Array(secretBytes)));
}

export const isApiKey = (value: string) => pattern.test(value);

export async function hashApiKey(key: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The non-secret start of a key that lets its owner recognise it later. */
export const keyStart = (key: string) => key.slice(0, keyPrefix.length + 4);

/** Read a key from `Authorization: Bearer <key>` or `X-API-Key: <key>`. */
export function requestKey(headers: Headers) {
  const authorization = headers.get("authorization")?.trim();
  const bearer = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const value = bearer ?? headers.get("x-api-key")?.trim();
  return value || undefined;
}
