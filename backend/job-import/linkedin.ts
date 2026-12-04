import { DomUtils, parseDocument } from "htmlparser2";
import { postingSource } from "./source";

type Element = ReturnType<typeof DomUtils.findAll>[number];
const hasClass = (el: Element, name: string) =>
  el.attribs.class?.split(/\s+/).includes(name);

export function checkLinkedInPageUrl(value: string, listing: string) {
  const url = new URL(value, listing);
  const source = postingSource(url.href);
  if (!url.pathname.startsWith("/jobs/view/") || source?.listing !== listing)
    throw new Error("Different LinkedIn listing.");
}

// Only read the public posting's own header and description. Guest pages also
// contain related-job cards, sign-in prompts and repeated compact headers.
export function readLinkedInPage(html: string, listing: string, id: string) {
  const doc = parseDocument(html);
  const elements = DomUtils.findAll(() => true, doc.children);
  const titles = elements.filter(
    (el) => el.name === "h1" && hasClass(el, "top-card-layout__title"),
  );
  const descriptions = elements.filter((el) =>
    hasClass(el, "description__text"),
  );
  if (titles.length > 1 || descriptions.length > 1)
    throw new Error("Open a single job listing.");

  const blocks: string[] = [];
  for (const el of elements) {
    const attrs = el.attribs;
    if (
      el.name === "script" &&
      attrs.type?.toLowerCase() === "application/ld+json"
    )
      blocks.push(DomUtils.textContent(el));
    if (
      el.name === "link" &&
      attrs.rel?.toLowerCase().split(/\s+/).includes("canonical")
    )
      checkLinkedInPageUrl(attrs.href, listing);
    if (el.name === "meta" && attrs.property === "og:url")
      checkLinkedInPageUrl(attrs.content, listing);
    if (
      hasClass(el, "closed-job__flavor--closed") ||
      hasClass(el, "closed-job") ||
      (attrs.name === "pageKey" &&
        /authwall|login|checkpoint|signup/i.test(attrs.content))
    )
      throw new Error("Listing unavailable.");
  }

  const title = titles[0];
  const description = descriptions[0];
  // A posting URN on the detail or its container identifies this role. Other
  // URNs on cards elsewhere in the page belong to recommendations.
  let header: Element | undefined;
  for (const node of [title, description]) {
    let el: Element | null = node ?? null;
    while (el) {
      const urn = el.attribs["data-semaphore-content-urn"];
      if (
        urn?.startsWith("urn:li:jobPosting:") &&
        urn !== "urn:li:jobPosting:" + id
      )
        throw new Error("Different LinkedIn listing.");
      if (node === title && hasClass(el, "top-card-layout")) header = el;
      el = el.parent?.type === "tag" ? el.parent : null;
    }
  }

  const headerText = (className: string) => {
    if (!header) return "";
    const el = DomUtils.findOne(
      (el) => hasClass(el, className) === true,
      header.children,
    );
    return el ? DomUtils.textContent(el).trim() : "";
  };
  const body =
    description &&
    DomUtils.findOne(
      (el) => hasClass(el, "show-more-less-html__markup") === true,
      description.children,
    );
  return {
    blocks,
    title: title ? DomUtils.textContent(title).trim() : "",
    companyName: headerText("topcard__org-name-link"),
    location: headerText("topcard__flavor--bullet"),
    html: body ? DomUtils.getInnerHTML(body) : "",
  };
}
