import { publicHop } from "./public-http";
import { postingSource } from "./source";
import { parseGreenhouse, parseJobPage } from "./posting";

export const unavailable =
  "Could not read this listing. Paste its job description instead.";

export async function boundedText(response: Response, limit: number) {
  if (
    !response.body ||
    Number(response.headers.get("content-length")) > limit
  ) {
    await response.body?.cancel();
    throw new Error("Response is too large or empty.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return text + decoder.decode();
      bytes += chunk.value.byteLength;
      if (bytes > limit) throw new Error("Response is too large.");
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    try {
      await reader.cancel();
    } finally {
      reader.releaseLock();
    }
  }
}

export async function readPublicJob(raw: string, request = publicHop) {
  const first = postingSource(raw);
  if (!first)
    throw new Error(
      "This listing site is unsupported. Paste its job description instead.",
    );
  let source = first;
  const signal = AbortSignal.timeout(8000);
  for (let hop = 0; hop <= 3; hop++) {
    const result = await request(
      source.url,
      source.kind === "greenhouse" ? "application/json" : "text/html",
      signal,
    );
    if (result.text !== undefined) {
      return source.kind === "greenhouse"
        ? parseGreenhouse(JSON.parse(result.text), source.id, source.listing)
        : parseJobPage(result.text, source.listing, source.kind === "lever");
    }
    if (!result.redirect || hop === 3) break;
    const next = postingSource(new URL(result.redirect, source.url).href);
    if (!next) break;
    source = next;
  }
  throw new Error(unavailable);
}
