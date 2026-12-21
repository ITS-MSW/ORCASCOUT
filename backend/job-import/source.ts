import { ListingError } from "./errors";

export const maxCopiedUrlLength = 16_384;
const maxRequestUrlLength = 2048;
const linkedInHost = /^(?:(?:www|[a-z]{2})\.)?linkedin\.com$/;
const indeedHost =
  /^(?:(?:www|[a-z]{2})\.)?indeed\.com$|^(?:www\.)?indeed\.(?:co\.uk|com\.au|ca|fr|de)$/;

export function isIndeedDetailPath(path: string) {
  return /^\/(?:m\/)?viewjob\/?$/.test(path) || /^\/job\/[^/]+\/?$/.test(path);
}

function indeedSource(url: URL) {
  const detail = isIndeedDetailPath(url.pathname);
  const slug = /^\/job\/(?:[^/]+-)?([0-9a-f]{16})\/?$/i.exec(url.pathname);
  const keys = [
    ...url.searchParams.getAll("jk"),
    ...url.searchParams.getAll("vjk"),
  ];
  if (slug) keys.push(slug[1]);
  const id = keys[0]?.toLowerCase();
  if (
    !id ||
    !/^[a-f0-9]{16}$/.test(id) ||
    keys.some((key) => key.toLowerCase() !== id) ||
    (url.pathname.startsWith("/job/") && !slug) ||
    (!detail &&
      !/^\/(?:jobs\/?|cmp\/[^/]+\/jobs\/?|[ql]-[^/]+\.html|(?:rc|pagead)\/clk)?$/.test(
        url.pathname,
      ))
  )
    return null;
  const listing = url.origin + "/viewjob?jk=" + id;
  const request = detail
    ? url.origin + url.pathname + (slug ? "" : "?jk=" + id)
    : listing;
  if (request.length > maxRequestUrlLength) return null;
  return { kind: "indeed" as const, id, listing, url: request };
}

function linkedInSource(url: URL) {
  const direct = /^\/jobs\/view\/(?:[^/]+-)?([1-9]\d{0,19})\/?$/.exec(
    url.pathname,
  );
  const selected = url.searchParams.getAll("currentJobId");
  const id = direct?.[1] ?? selected[0];
  if (
    !id ||
    !/^[1-9]\d{0,19}$/.test(id) ||
    selected.some((value) => value !== id) ||
    (!direct &&
      !/^\/jobs(?:\/(?:search|search-results|collections(?:\/[\w-]+)?))?\/?$/.test(
        url.pathname,
      ))
  )
    return null;

  const listing = "https://www.linkedin.com/jobs/view/" + id + "/";
  // A public numeric URL can redirect to a country host and title slug.
  // Request that path verbatim on direct links; the saved identity stays stable.
  const request = direct ? url.origin + url.pathname : listing;
  if (request.length > maxRequestUrlLength) return null;
  return { kind: "linkedin" as const, id, url: request, listing };
}

/** Canonical listing and request URLs. Transport independently validates and
 * pins public DNS addresses for every connection, including redirects. */
function resolvePostingSource(raw: string) {
  if (!raw || raw.length > maxCopiedUrlLength) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const { hostname, pathname } = url;
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(hostname) ||
    /\.(?:localhost|local|internal|lan|test|invalid|onion|arpa|home|corp)$/i.test(
      hostname,
    )
  )
    return null;

  if (indeedHost.test(hostname))
    return (
      indeedSource(url) ??
      "Open one Indeed job and copy its link, or paste its title, company, location and description."
    );
  if (linkedInHost.test(hostname)) {
    const source = linkedInSource(url);
    if (!source && /^\/jobs(?:\/|$)/.test(pathname))
      return "Use a LinkedIn link with one job ID. Open the job and copy its direct link, or paste its description.";
    return source;
  }
  if (raw.length > maxRequestUrlLength) return null;

  const greenhouse =
    hostname === "boards-api.greenhouse.io"
      ? /^\/v1\/boards\/([a-z0-9_-]+)\/jobs\/(\d+)\/?$/i.exec(pathname)
      : ["boards.greenhouse.io", "job-boards.greenhouse.io"].includes(hostname)
        ? /^\/([a-z0-9_-]+)\/jobs\/(\d+)\/?$/i.exec(pathname)
        : null;
  if (greenhouse) {
    const [, board, id] = greenhouse;
    return {
      kind: "greenhouse" as const,
      id,
      url:
        "https://boards-api.greenhouse.io/v1/boards/" +
        board +
        "/jobs/" +
        id +
        "?pay_transparency=true",
      listing: "https://job-boards.greenhouse.io/" + board + "/jobs/" + id,
    };
  }
  // Retain common posting identifiers; omit tracking, credentials and fragments.
  const listing = new URL(url.href);
  listing.search = "";
  listing.hash = "";
  for (const key of ["jobId", "jobid", "job_id", "gh_jid", "id"]) {
    const value = url.searchParams.get(key);
    if (value && /^[a-z0-9_-]{1,80}$/i.test(value))
      listing.searchParams.set(key, value);
  }
  const lever = ["jobs.lever.co", "jobs.eu.lever.co"].includes(hostname);
  return {
    kind: lever ? ("lever" as const) : ("page" as const),
    id: "",
    url: listing.href,
    listing: listing.href,
  };
}

export function postingSource(raw: string) {
  const source = resolvePostingSource(raw);
  return typeof source === "string" ? null : source;
}

export function requirePostingSource(raw: string) {
  const source = resolvePostingSource(raw);
  if (typeof source === "string") throw new ListingError(source, "unsupported");
  if (source) return source;
  throw new ListingError(
    "This listing site is unsupported. Paste its job description instead.",
    "unsupported",
  );
}
