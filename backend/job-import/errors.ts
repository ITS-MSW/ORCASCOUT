export const unavailable =
  "Could not read this listing. Paste its job description instead.";

/** Why a listing could not be read, so agents can tell a blocked site from a dead link. */
export type ListingProblem =
  | "blocked"
  | "not_found"
  | "unreadable"
  | "unsupported"
  | "rate_limited"
  | "unavailable";

// Only these locally authored messages may be shown by the authenticated action.
export class ListingError extends Error {
  constructor(
    message: string,
    readonly problem: ListingProblem = "unavailable",
  ) {
    super(message);
  }
}

export const siteBlocked =
  "This site blocks automated reading (HTTP 403 or a bot check). Paste its job description instead.";
export const listingNotFound =
  "No listing was found at this link (HTTP 404). It may have closed. Check the link or paste its job description.";
export const listingUnreadable =
  "Mitos opened this page but couldn't find a job listing on it. Paste its job description instead.";
export const rateLimited =
  "The listing site is limiting requests. Try again later or paste the job description.";

export const indeedDenied =
  "Indeed did not allow Mitos to read this job. Copy its title, company, location and description, then paste them here.";
export const indeedUnavailable =
  "This Indeed listing is no longer available at this link. Paste the job text if you have it.";
