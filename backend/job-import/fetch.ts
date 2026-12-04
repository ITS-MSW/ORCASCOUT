import { publicHop } from "./public-http";
import {
  isIndeedDetailPath,
  postingSource,
  requirePostingSource,
} from "./source";
import { parseGreenhouse, parseJobPage } from "./posting";
import { unavailable } from "./errors";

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
  let source = requirePostingSource(raw);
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
        : parseJobPage(result.text, source);
    }
    if (!result.redirect || hop === 3) break;
    const destination = new URL(result.redirect, source.url);
    const next = postingSource(destination.href);
    if (!next) break;
    if (source.kind === "indeed") {
      if (
        next.kind !== "indeed" ||
        next.id !== source.id ||
        !isIndeedDetailPath(destination.pathname)
      )
        break;
      source = { ...next, listing: source.listing };
      continue;
    }
    if (
      source.kind === "linkedin" &&
      (next.kind !== "linkedin" ||
        next.id !== source.id ||
        !destination.pathname.startsWith("/jobs/view/"))
    )
      break;
    source = next;
  }
  throw new Error(unavailable);
}
