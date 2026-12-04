export const unavailable =
  "Could not read this listing. Paste its job description instead.";

// Only these locally authored messages may be shown by the authenticated action.
export class ListingError extends Error {}

export const indeedDenied =
  "Indeed did not allow Mitos to read this job. Copy its title, company, location and description, then paste them here.";
export const indeedUnavailable =
  "This Indeed listing is no longer available at this link. Paste the job text if you have it.";
