import { parseCompanyWebsite } from "../company-website";

// Import only a declared homepage. Recruiting links and organization profiles
// commonly appear in sameAs alongside the employer's own site.
const platformDomains = new Set([
  "greenhouse.io", "greenhouse.com", "lever.co", "ashbyhq.com", "myworkdayjobs.com",
  "workdayjobs.com", "workday.com", "workable.com", "smartrecruiters.com", "icims.com",
  "recruitee.com", "bamboohr.com", "teamtailor.com", "jobvite.com", "applytojob.com",
  "breezy.hr", "successfactors.com", "successfactors.eu", "taleo.net", "personio.de",
  "personio.com", "personio.jobs", "rippling.com", "dayforcehcm.com", "ultipro.com",
  "join.com", "jazz.co", "apply.work", "jobs2web.com", "talent.com", "workatastartup.com",
  "linkedin.com", "ziprecruiter.com", "wellfound.com", "builtin.com", "simplyhired.com",
  "facebook.com", "instagram.com", "x.com", "twitter.com", "youtube.com", "crunchbase.com",
  "bit.ly", "t.co", "lnkd.in",
]);

function isPlatform(host: string) {
  const labels = host.split(".");
  return labels.some((label, i) =>
    ["indeed", "glassdoor", "monster"].includes(label) ||
    platformDomains.has(labels.slice(i).join(".")),
  );
}

function employerHomepage(value: unknown, listing: string): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return;
  const site = parseCompanyWebsite(value);
  if (!site || site.search || site.hash || site.port ||
      !/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?$/i.test(site.pathname) ||
      /(?:^|\.)(?:jobs?|careers?|apply|recruitment|recruiting)\./i.test(site.hostname) ||
      isPlatform(site.hostname)) return;
  const source = parseCompanyWebsite(listing);
  if (source?.hostname === site.hostname && source.pathname === site.pathname) return;
  return site.href;
}

export function explicitCompanyWebsite(candidates: unknown[], listing: string) {
  const websites = new Set<string>();
  for (const candidate of candidates) {
    const website = employerHomepage(candidate, listing);
    if (website) websites.add(website);
  }
  return websites.size === 1 ? [...websites][0] : undefined;
}
