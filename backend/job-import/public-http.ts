import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";
import { get } from "node:https";
import type { IncomingMessage } from "node:http";
import {
  indeedDenied,
  indeedUnavailable,
  ListingError,
  listingNotFound,
  rateLimited,
  siteBlocked,
} from "./errors";
import { postingSource } from "./source";

export function publicAddress(value: string) {
  if (!ipaddr.isValid(value) || value.includes("%")) return false;
  const address = ipaddr.parse(value);
  // Azure's infrastructure endpoint is in otherwise globally routable space.
  if (address.range() !== "unicast" || address.toString() === "168.63.129.16")
    return false;
  return (
    address.kind() === "ipv4" || (address.toByteArray()[0] & 0xe0) === 0x20
  );
}

export function checkedLookup(
  expected: string,
  resolve = (name: string) => lookup(name + ".", { all: true }),
): LookupFunction {
  return (name, options, callback) => {
    if (name !== expected) {
      callback(new Error("Unexpected listing host."), "", 0);
      return;
    }
    void resolve(name).then(
      (answers: LookupAddress[]) => {
        if (!answers.length || answers.some((a) => !publicAddress(a.address))) {
          callback(new Error("A public listing address is required."), "", 0);
          return;
        }
        const selected = answers.find((a) => a.family === 4) ?? answers[0];
        if (options.all) callback(null, answers);
        else callback(null, selected.address, selected.family);
      },
      () => callback(new Error("Listing host unavailable."), "", 0),
    );
  };
}

// Node's TLS connection consumes the checked address without a second DNS lookup.
// Each hop gets a new socket and verifies the certificate against the URL host.
export async function publicHop(
  href: string,
  accept: string,
  signal: AbortSignal,
  request = get,
) {
  const url = new URL(href);
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    request(
      url,
      {
        agent: false,
        lookup: checkedLookup(url.hostname),
        servername: url.hostname,
        signal,
        maxHeaderSize: 16384,
        headers: {
          accept,
          "accept-encoding": "identity",
          "user-agent": "OrcaScout/2 (Job listing importer)",
        },
      },
      resolve,
    ).once("error", reject);
  });
  try {
    const { statusCode, headers } = response;
    if (statusCode === 429) throw new ListingError(rateLimited, "rate_limited");
    const indeed = postingSource(href)?.kind === "indeed";
    if (
      statusCode === 401 ||
      statusCode === 403 ||
      headers["cf-mitigated"] === "challenge"
    )
      throw new ListingError(indeed ? indeedDenied : siteBlocked, "blocked");
    if (statusCode === 404 || statusCode === 410)
      throw new ListingError(
        indeed ? indeedUnavailable : listingNotFound,
        "not_found",
      );
    if (
      [301, 302, 303, 307, 308].includes(statusCode ?? 0) &&
      typeof headers.location === "string"
    )
      return { redirect: headers.location };
    const mime = String(headers["content-type"] ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (
      statusCode !== 200 ||
      mime !== accept ||
      (headers["content-encoding"] &&
        headers["content-encoding"] !== "identity")
    )
      throw new Error("Listing unavailable.");
    const maxBytes = 1024 * 1024;
    if (Number(headers["content-length"]) > maxBytes)
      throw new Error("Listing is too large.");
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response) {
      const data = Buffer.from(chunk);
      size += data.length;
      if (size > maxBytes) throw new Error("Listing is too large.");
      chunks.push(data);
    }
    return { text: Buffer.concat(chunks, size).toString("utf8") };
  } finally {
    response.destroy();
  }
}
