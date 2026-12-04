export const maxPostingLength = 16_000;

export interface ImportedJob {
  title: string;
  companyName: string;
  location: string;
  salary: string;
  remoteType: string;
  description: string;
  url: string;
}

export function arrangement(value: string): string {
  if (/^(remote|telecommute|fully remote)$/i.test(value)) return "Remote";
  if (/^hybrid$/i.test(value)) return "Hybrid";
  if (/^on[ -]?site$/i.test(value)) return "On-site";
  return "";
}

const labels: Record<string, keyof Omit<ImportedJob, "description" | "url">> = {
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
};

export function parsePostingText(text: string, url = ""): ImportedJob {
  const description = text.trim().slice(0, maxPostingLength);
  const job = {
    title: "",
    companyName: "",
    location: "",
    salary: "",
    remoteType: "",
    description,
    url,
  };
  for (const line of description.split(/\r?\n/)) {
    const match = /^\s*([a-z ]{2,20})\s*:\s*(.+?)\s*$/i.exec(line);
    if (!match) continue;
    const label = match[1].trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(labels, label)) continue;
    const key = labels[label];
    if (!job[key])
      job[key] =
        key === "remoteType" ? arrangement(match[2]) : match[2].slice(0, 300);
  }
  return job;
}
