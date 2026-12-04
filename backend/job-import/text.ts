import { explicitCompanyWebsite } from "./employer-website";

export const maxPostingLength = 16_000;

export interface ImportedJob {
  title: string;
  companyName: string;
  companyWebsite?: string;
  location: string;
  salary: string;
  remoteType: string;
  description: string;
  url: string;
}

export function arrangement(value: string): string {
  // A copied listing may state this as a short sentence or metadata line.
  if (
    /^(?:(?:ce |le )?(?:stage|poste)(?: (?:est proposé|se déroule))?\s*[:–-]?\s+)?(?:en |à )?100\s*%\s+(?:en )?télétravail[.!]?$/i.test(
      value,
    )
  )
    return "Remote";
  if (
    /^(?:(?:100\s*%|fully|en)\s+)?(?:remote(?: work)?|telecommute|télétravail)(?:\s+(?:complet|à 100\s*%))?$/i.test(
      value,
    )
  )
    return "Remote";
  if (/^(?:hybrid(?: work)?|(?:travail )?hybride)$/i.test(value))
    return "Hybrid";
  if (/^(?:on[ -]?site|in[ -]person|(?:en )?présentiel|sur site)$/i.test(value))
    return "On-site";
  return "";
}

const labels: Record<string, keyof Omit<ImportedJob, "description" | "url" | "companyWebsite">> = {
  role: "title",
  position: "title",
  title: "title",
  "job title": "title",
  company: "companyName",
  employer: "companyName",
  organization: "companyName",
  location: "location",
  salary: "salary",
  compensation: "salary",
  pay: "salary",
  "work arrangement": "remoteType",
  "workplace type": "remoteType",
  "remote type": "remoteType",
  poste: "title",
  "intitulé du poste": "title",
  entreprise: "companyName",
  employeur: "companyName",
  société: "companyName",
  lieu: "location",
  ville: "location",
  localisation: "location",
  salaire: "salary",
  rémunération: "salary",
  "mode de travail": "remoteType",
  modalité: "remoteType",
};

// Indeed's clipboard header is an ordered group above a job-details section.
// Outside that recognizable layout, retain free text without guessing a header.
function readIndeedClipboard(lines: string[], job: ImportedJob) {
  const details =
    /^(?:Job details|Détails de l['’](?:emploi|offre)|Détails du poste)$/i;
  const body = /^(?:Full job description|Description (?:complète )?du poste)$/i;
  const boundary = lines.findIndex(
    (line) => details.test(line) || body.test(line),
  );
  if (boundary < 0) return;
  const header = lines.slice(0, boundary);
  const start =
    header.map((line) => line.toLowerCase()).lastIndexOf("job post details") +
    1;
  const fields = header
    .slice(start)
    .filter(
      (line) =>
        !/^(?:[·•&-]|&nbsp;|[0-5][.,]\d(?:\s.*)?|\(part of .+\))$/i.test(line),
    );
  const [title, company, place] = fields;
  if (
    title &&
    company &&
    place &&
    [title, company, place].every(
      (line) =>
        line.length <= 180 &&
        !/[:!?]|^https?:|^(?:apply|postuler|job search|sign in|connexion|accueil|emplois?\b|skip to|passer au)/i.test(
          line,
        ),
    ) &&
    !/^[\d$€£]|\b(?:an hour|par mois|full-time|temps plein)\b/i.test(place) &&
    (fields.length === 3 ||
      fields
        .slice(3)
        .some((line) =>
          /^(?:apply\b|postuler\b|[\d$€£]|CDI\b|CDD\b|temps plein|full.time|part.time)/i.test(
            line,
          ),
        ))
  ) {
    job.title = title.replace(/\s*[-–]\s*job post$/i, "");
    job.companyName = company;
    const [location, mode] = place.split(/\s*[•·]\s*/);
    job.location = location;
    if (mode) job.remoteType ||= arrangement(mode);
    const pay = fields
      .slice(3)
      .find((line) =>
        /(?:[$€£]\s*\d|\d[\d.,\s]*\s*(?:dh[s]?|mad|usd|eur|[$€£])(?:\s|$))/i.test(
          line,
        ),
      );
    if (pay)
      job.salary ||= pay
        .split(/\s+[-–]\s+(?=full.time|part.time|temps |CD[ID])/i)[0]
        .slice(0, 300);
  }
  const end = lines.findIndex((line) => body.test(line));
  const metadata = lines.slice(boundary, end < 0 ? undefined : end);
  for (const [index, label] of metadata.entries()) {
    const value = metadata[index + 1];
    if (
      !value ||
      /^(?:Location|Lieu|Salaire|Pay|Job type|Type de poste)$/i.test(value)
    )
      continue;
    if (/^(?:Lieu|Location)$/i.test(label))
      job.location ||= value.slice(0, 300);
    if (/^(?:Salaire|Pay)$/i.test(label) && /\d/.test(value))
      job.salary ||= value.slice(0, 300);
  }
}

export function parseListingBody(text: string, url = ""): ImportedJob {
  const description = text.trim().slice(0, maxPostingLength);
  const job: ImportedJob = {
    title: "",
    companyName: "",
    location: "",
    salary: "",
    remoteType: "",
    description,
    url,
  };
  const lines = description
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const websites: string[] = [];
  for (const line of lines) {
    const match = /^([\p{L} ]{2,30})\s*:\s*(.+?)\s*$/u.exec(line);
    if (match && /^(?:lieu du poste|work location)$/i.test(match[1].trim())) {
      const mode = arrangement(match[2]);
      if (mode) job.remoteType ||= mode;
      else job.location ||= match[2].slice(0, 300);
      continue;
    }
    job.remoteType ||= arrangement(line);
    if (!match) continue;
    const label = match[1].trim().toLowerCase();
    if (["company website", "employer website", "company homepage", "employer homepage"].includes(label)) {
      websites.push(match[2]);
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(labels, label)) continue;
    const key = labels[label];
    if (!job[key])
      job[key] =
        key === "remoteType" ? arrangement(match[2]) : match[2].slice(0, 300);
  }
  const website = explicitCompanyWebsite(websites, url);
  if (website) job.companyWebsite = website;
  return job;
}

export function parsePostingText(text: string, url = ""): ImportedJob {
  const job = parseListingBody(text, url);
  readIndeedClipboard(
    job.description
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
    job,
  );
  return job;
}
