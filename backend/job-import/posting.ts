import { Parser } from "htmlparser2";
import { decodeHTML } from "entities";
import { checkLinkedInPageUrl, readLinkedInPage } from "./linkedin";
import { checkIndeedPageUrl, readIndeedPage } from "./indeed-page";
import { indeedUnavailable, ListingError, listingNotFound } from "./errors";
import type { postingSource } from "./source";
import { explicitCompanyWebsite } from "./employer-website";
import { arrangement, maxPostingLength, parseListingBody } from "./text";

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function field(value: unknown) {
  return typeof value === "string" ? value.trim().slice(0, 300) : "";
}
function many(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

// Parse markup as data. Scripts supply JSON-LD only; they are never executed.
function readMarkup(html: string) {
  const blocks: string[] = [];
  let text = "",
    json = "",
    workplace = "",
    posting = false;
  let hidden = 0,
    depth = 0,
    scriptDepth = -1,
    workplaceDepth = -1;
  type Region = {
    name: string;
    depth: number;
    text: string;
    headings: string[];
    headingDepth: number;
  };
  const regions: Region[] = [];
  const active: Region[] = [];
  const excluded = new Set([
    "script",
    "style",
    "noscript",
    "head",
    "template",
    "nav",
    "form",
    "footer",
    "aside",
  ]);
  const block = new Set(["p", "br", "div", "li", "h1", "h2", "h3", "section"]);
  function append(value: string) {
    if (hidden) return;
    text += value;
    for (const region of active) {
      region.text += value;
      if (region.headingDepth >= 0)
        region.headings[region.headings.length - 1] += value;
    }
  }
  const parser = new Parser({
    onopentag(name, attrs) {
      depth++;
      if (excluded.has(name)) hidden++;
      if (
        name === "script" &&
        attrs.type?.trim().toLowerCase() === "application/ld+json"
      ) {
        scriptDepth = depth;
        json = "";
      }
      // Two bounded scopes are enough for a main element containing an article.
      if (
        !hidden &&
        (name === "article" || name === "main") &&
        active.length < 2 &&
        regions.length < 10
      ) {
        const region = {
          name,
          depth,
          text: "",
          headings: [],
          headingDepth: -1,
        };
        regions.push(region);
        active.push(region);
      }
      if (name === "h1" && !hidden)
        for (const region of active) {
          region.headingDepth = depth;
          region.headings.push("");
        }
      const classes = (attrs.class || "").split(/\s+/);
      if (classes.includes("posting-headline")) posting = true;
      if (classes.includes("workplaceTypes")) workplaceDepth = depth;
      if (block.has(name)) append("\n");
    },
    ontext(value) {
      if (scriptDepth >= 0) json += value;
      append(value);
      if (!hidden && workplaceDepth >= 0) workplace += value;
    },
    onclosetag(name) {
      if (depth === scriptDepth) {
        blocks.push(json);
        scriptDepth = -1;
      }
      if (depth === workplaceDepth) workplaceDepth = -1;
      for (const region of active)
        if (region.headingDepth === depth) region.headingDepth = -1;
      if (active[active.length - 1]?.depth === depth) active.pop();
      if (excluded.has(name)) hidden--;
      if (block.has(name)) append("\n");
      depth--;
    },
  });
  parser.end(html);
  const clean = (s: string) =>
    s
      .replace(/[^\S\n]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, maxPostingLength);
  const articles = regions.filter((r) => r.name === "article");
  const region =
    articles.length === 1 && articles[0].headings.length === 1
      ? articles[0]
      : regions.find((r) => r.name === "main");
  const heading =
    region?.headings.length === 1 ? field(region.headings[0]) : "";
  const detail =
    region &&
    articles.length <= 1 &&
    heading &&
    !/\b(?:job search|job openings|careers at|open positions|search results|access denied|sign in|page not found)\b/i.test(
      heading,
    ) &&
    !/^(?:jobs|careers|vacancies|open roles|opportunities)$/i.test(heading) &&
    /\b(?:responsibilities|qualifications|about (?:this|the) (?:role|position)|what you(?:.ll| will) do|job description)\b/i.test(
      region.text,
    )
      ? { title: heading, text: clean(region.text) }
      : undefined;
  return { blocks, posting, workplace, text: clean(text), detail };
}

function findPostings(block: string) {
  let root: unknown;
  try {
    root = JSON.parse(block);
  } catch {
    return [];
  }
  const pending = [...many(root)];
  const matches: Record<string, unknown>[] = [];
  while (pending.length) {
    const item = object(pending.pop());
    if (
      many(item["@type"]).some(
        (type) =>
          typeof type === "string" &&
          /^(?:https?:\/\/schema\.org\/)?JobPosting$/.test(type),
      )
    )
      matches.push(item);
    if (item["@graph"])
      for (const member of many(item["@graph"])) pending.push(member);
  }
  return matches;
}

function salaryRange(
  low: unknown,
  high: unknown,
  currency: unknown,
  unit: unknown,
  cents = false,
) {
  const amounts = [low, high].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0,
  );
  if (!amounts.length) return "";
  const range = [...new Set(amounts)]
    .map((n) => (cents ? n / 100 : n).toLocaleString("en-US"))
    .join("–");
  return [field(currency), range, field(unit)].filter(Boolean).join(" ");
}

export function parseGreenhouse(data: unknown, id: string, listing: string) {
  const entry = object(data);
  if (String(entry.id) !== id || !field(entry.title))
    throw new Error("Listing unavailable.");
  const markup = typeof entry.content === "string" ? entry.content : "";
  const job = parseListingBody(
    readMarkup(/^\s*&lt;/i.test(markup) ? decodeHTML(markup) : markup).text,
    listing,
  );
  job.title = decodeHTML(field(entry.title));
  job.companyName = decodeHTML(field(entry.company_name)) || job.companyName;
  job.location = field(object(entry.location).name) || job.location;
  const pay = many(entry.pay_input_ranges)
    .map(object)
    .map((item) => {
      const amount = salaryRange(
        item.min_cents,
        item.max_cents,
        item.currency_type,
        "",
        true,
      );
      return (
        amount &&
        [field(item.title).replace(/:$/, ""), amount].filter(Boolean).join(": ")
      );
    })
    .filter(Boolean);
  job.salary = pay.join("; ").slice(0, 300) || job.salary;
  return job;
}

export function parseJobPage(
  html: string,
  source: NonNullable<ReturnType<typeof postingSource>>,
) {
  const { listing } = source;
  const lever = source.kind === "lever";
  const detailPage =
    source.kind === "linkedin"
      ? readLinkedInPage(html, listing, source.id)
      : source.kind === "indeed"
        ? readIndeedPage(html, listing, source.id)
        : null;
  const page = readMarkup(detailPage?.html ?? html);
  const matches = (detailPage?.blocks ?? page.blocks).flatMap(findPostings);
  if (matches.length > 1) throw new Error("Open a single job listing.");
  const item = matches[0];
  if (detailPage && item) {
    if (typeof item.url === "string") {
      if (source.kind === "indeed")
        checkIndeedPageUrl(item.url, listing, source.id);
      else checkLinkedInPageUrl(item.url, listing);
    }
    if (typeof item.validThrough === "string") {
      const expiry = /^\d{4}-\d{2}-\d{2}$/.test(item.validThrough)
        ? item.validThrough + "T23:59:59.999Z"
        : item.validThrough;
      if (Date.parse(expiry) < Date.now()) {
        if (source.kind === "indeed") throw new ListingError(indeedUnavailable, "not_found");
        throw new ListingError(listingNotFound, "not_found");
      }
    }
  }
  const leverDetail = lever && page.posting;
  const detail = detailPage
    ? detailPage.title && page.text
      ? { title: field(detailPage.title), text: page.text }
      : undefined
    : page.detail;
  if (!item && !leverDetail && !detail) throw new Error("Listing unavailable.");
  const description =
    typeof item?.description === "string"
      ? readMarkup(item.description).text
      : "";
  const job = parseListingBody(
    description || detail?.text || (leverDetail ? page.text : ""),
    listing,
  );
  job.title ||= detail?.title ?? "";
  if (detailPage) {
    if (source.kind === "indeed")
      job.title = field(detailPage.title) || job.title;
    job.companyName = field(detailPage.companyName) || job.companyName;
    job.location = field(detailPage.location) || job.location;
  }
  if (item) {
    job.title = field(item.title) || job.title;
    const employer = object(item.hiringOrganization);
    job.companyName = field(employer.name) || job.companyName;
    const website = explicitCompanyWebsite([...many(employer.url), ...many(employer.sameAs)], listing);
    if (website) job.companyWebsite = website;
    job.location =
      many(item.jobLocation)
        .map((place) => {
          const address = object(place).address;
          if (typeof address === "string") return field(address);
          const { addressLocality, addressRegion, addressCountry } =
            object(address);
          return [
            field(addressLocality),
            field(addressRegion),
            field(addressCountry) || field(object(addressCountry).name),
          ]
            .filter(Boolean)
            .join(", ");
        })
        .filter(Boolean)
        .join("; ")
        .slice(0, 300) || job.location;
    const salary = object(item.baseSalary),
      amount = object(salary.value);
    job.salary =
      salaryRange(
        amount.minValue ?? amount.value ?? salary.value,
        amount.maxValue,
        salary.currency,
        amount.unitText,
      ) || job.salary;
  }
  job.remoteType =
    arrangement(field(item?.jobLocationType)) ||
    (lever ? arrangement(page.workplace.trim()) : "") ||
    job.remoteType;
  if (!job.title && !job.description) throw new Error("Listing unavailable.");
  return job;
}
