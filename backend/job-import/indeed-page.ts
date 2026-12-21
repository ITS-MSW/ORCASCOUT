import { DomUtils, parseDocument } from "htmlparser2";
import { indeedDenied, indeedUnavailable, ListingError } from "./errors";
import { isIndeedDetailPath, postingSource } from "./source";

export function checkIndeedPageUrl(value: string, listing: string, id: string) {
  const url = new URL(value, listing);
  const target = postingSource(url.href);
  if (
    target?.kind !== "indeed" ||
    target.id !== id ||
    !isIndeedDetailPath(url.pathname)
  )
    throw new Error("Different Indeed listing.");
}

export function readIndeedPage(html: string, listing: string, id: string) {
  const nodes = DomUtils.findAll(() => true, parseDocument(html).children);
  const blocks: string[] = [];
  for (const el of nodes) {
    const a = el.attribs;
    if (
      ((el.name === "title" || el.name === "h1") &&
        /^(?:just a moment|(?:additional )?verification required|security check(?:point)?|access denied|vérification supplémentaire requise)\b/i.test(
          DomUtils.textContent(el).trim(),
        )) ||
      (el.name === "form" && a.id === "challenge-form")
    )
      throw new ListingError(indeedDenied, "blocked");
    if (el.name === "script" && a.type?.toLowerCase() === "application/ld+json")
      blocks.push(DomUtils.textContent(el));
    if (
      el.name === "link" &&
      a.rel?.toLowerCase().split(/\s+/).includes("canonical")
    )
      checkIndeedPageUrl(a.href, listing, id);
    if (el.name === "meta" && a.property === "og:url")
      checkIndeedPageUrl(a.content, listing, id);
    if (
      a["data-testid"] === "job-expired-message" ||
      a.id === "job-expired-message" ||
      ((el.name === "h1" || a.role === "alert") &&
        /^(?:this job has expired|cette offre (?:d['’]emploi )?a expiré)/i.test(
          DomUtils.textContent(el).trim(),
        ))
    )
      throw new ListingError(indeedUnavailable, "not_found");
  }
  const descriptions = nodes.filter(
    (el) => el.attribs.id === "jobDescriptionText",
  );
  if (descriptions.length > 1) throw new Error("Open a single job listing.");
  const headings = nodes.filter((el) => el.name === "h1");
  const textByTestId = (testId: string) => {
    const found = nodes.filter((el) => el.attribs["data-testid"] === testId);
    return found.length === 1 ? DomUtils.textContent(found[0]).trim() : "";
  };
  return {
    blocks,
    title:
      headings.length === 1
        ? DomUtils.textContent(headings[0])
            .trim()
            .replace(/\s*[-–]\s*job post$/i, "")
        : "",
    companyName: textByTestId("inlineHeader-companyName"),
    location: textByTestId("inlineHeader-companyLocation"),
    html: descriptions[0] ? DomUtils.getInnerHTML(descriptions[0]) : "",
  };
}
