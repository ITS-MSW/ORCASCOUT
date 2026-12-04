/** Canonical listing and request URLs. Transport independently validates and
 * pins public DNS addresses for every connection, including redirects. */
export function postingSource(raw: string) {
  if (!raw || raw.length > 2048) return null;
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
