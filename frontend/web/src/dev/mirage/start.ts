import { browserKey, scenario } from "../../lib/browser-workspace";
import { browserCvs } from "../../data/cv-files";
import { createdAt, directory, jobs, profile, templates } from "./fixtures";
import sampleCv from "./sample-cv.pdf?raw";
import { applications, companies, contacts, outreachTemplates } from "./pipeline-fixtures";
import { logoCompanies, logoContact, logoJobs } from "./logo-fixtures";
import type { Directory } from "../../data/directory";
import { cvMime } from "@orcascout/backend/cv-formats";

const keys = {
  jobs: browserKey("orcascout.local-board.v1"), directory: browserKey("orcascout.local-directory.v1"),
  templates: browserKey("orcascout.templates.v1"), profile: browserKey("orcascout.profile.v1"),
  localCvSeeds: browserKey("local-cv-seeds"),
};
const cvAssets = import.meta.glob<string>("./cv-samples/*", { eager: true, query: "?url", import: "default" });
const cvNames: Record<string, string> = {
  "product-design": "Product design portfolio resume", accessibility: "Accessibility specialist resume",
  research: "User research resume", engineering: "Frontend engineering resume", operations: "Design operations resume", content: "Content design resume",
};

async function seedCvs(upgrading: boolean) {
  const existing = new Set((await browserCvs.list()).map(row => row.id));
  if (!upgrading && !existing.has("cv-sam-vale")) {
    const file = new File([sampleCv], "sam-vale-cv.pdf", { type: "application/pdf" });
    await browserCvs.add(file, "Product design resume", { id: "cv-sam-vale", createdAt });
  }
  if (scenario === "starting-out") return;
  for (const [index, [path, url]] of Object.entries(cvAssets).entries()) {
    const filename = path.slice(path.lastIndexOf("/") + 1);
    const [stem, extension] = filename.split(".");
    const id = "pipeline-cv-" + stem;
    if (existing.has(id)) continue;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Could not load the example resume.");
    const type = extension === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const file = new File([await response.blob()], filename, { type });
    await browserCvs.add(file, cvNames[stem], { id, createdAt: createdAt - (index + 1) * 86_400_000 });
  }
}

async function seedLocalCvs() {
  if (!import.meta.env.DEV || scenario !== "populated") return;
  const sources = import.meta.glob<string>("./local-cvs/*.{pdf,png,jpg,jpeg,webp}", {
    eager: true, query: "?url", import: "default",
  });
  const seeded = new Set<string>(JSON.parse(localStorage.getItem(keys.localCvSeeds) ?? "[]"));
  const additions = Object.entries(sources).filter(([path]) => !seeded.has(path));
  if (!additions.length) return;
  const existing = new Set((await browserCvs.list()).map(row => row.id));
  const timestamp = Date.now();
  for (const [index, [path, url]] of additions.entries()) {
    const filename = path.slice(path.lastIndexOf("/") + 1);
    const id = "local-cv-" + filename;
    if (!existing.has(id)) {
      const dot = filename.lastIndexOf(".");
      const extension = filename.slice(dot + 1).toLowerCase();
      const response = await fetch(url);
      if (!response.ok) throw new Error("Could not load the local resume sample.");
      const file = new File([await response.blob()], filename, { type: cvMime(extension) });
      const name = filename.slice(0, dot) + " (" + extension.toUpperCase() + ")";
      await browserCvs.add(file, name, { id, createdAt: timestamp - index });
    }
    seeded.add(path);
    localStorage.setItem(keys.localCvSeeds, JSON.stringify([...seeded]));
  }
}

function appendMissing<T extends { id: string }>(previous: T[], additions: T[]): T[] {
  const known = new Set(previous.map(row => row.id));
  return [...previous, ...additions.filter(row => !known.has(row.id))];
}

function seedWorkspace(upgrading: boolean) {
  const small = scenario === "starting-out";
  const initialJobs = small ? jobs.slice(1, 3) : jobs;
  const baseJobs = JSON.parse(localStorage.getItem(keys.jobs) ?? JSON.stringify(upgrading ? [] : initialJobs)) as typeof jobs;
  const baseDirectory = JSON.parse(localStorage.getItem(keys.directory) ?? JSON.stringify(upgrading ? { contacts: [], companies: [] } : directory)) as Directory;
  const baseTemplates = JSON.parse(localStorage.getItem(keys.templates) ?? JSON.stringify(upgrading ? [] : templates)) as typeof templates;
  const extraJobs = scenario === "interview-week"
    ? applications.map((job, i) => i % 4 === 0 ? job : { ...job, status: "interview" })
    : applications;
  localStorage.setItem(keys.jobs, JSON.stringify(appendMissing(baseJobs, small ? [] : extraJobs)));
  localStorage.setItem(keys.directory, JSON.stringify({
    companies: appendMissing(baseDirectory.companies, small ? [] : companies),
    contacts: appendMissing(baseDirectory.contacts, small ? [] : contacts),
  }));
  localStorage.setItem(keys.templates, JSON.stringify(appendMissing(baseTemplates, small ? [] : outreachTemplates)));
  if (!upgrading && !localStorage.getItem(keys.profile)) localStorage.setItem(keys.profile, JSON.stringify(profile));
}

function seedCompanyLogos() {
  const stored = JSON.parse(localStorage.getItem(keys.directory) ?? '{"contacts":[],"companies":[]}') as Directory;
  const storedJobs = JSON.parse(localStorage.getItem(keys.jobs) ?? "[]") as typeof jobs;
  const existingJobs = new Set(storedJobs.map(job => job.id));
  const additions = logoJobs.filter(job => !existingJobs.has(job.id));
  localStorage.setItem(keys.directory, JSON.stringify({
    companies: appendMissing(stored.companies, logoCompanies),
    contacts: appendMissing(stored.contacts, [logoContact]),
  }));
  localStorage.setItem(keys.jobs, JSON.stringify([...additions, ...storedJobs]));
}

async function reset() {
  const db = indexedDB.deleteDatabase(browserKey("orcascout-cv-library"));
  await new Promise<void>((resolve, reject) => {
    db.onsuccess = () => resolve();
    db.onerror = () => reject(db.error);
    db.onblocked = () => reject(new Error("Close other tabs using this workspace and retry."));
  });
  for (const key of Object.values(keys)) localStorage.removeItem(key);
  localStorage.removeItem(browserKey("initialized"));
}

export async function prepareMirage() {
  const url = new URL(location.href);
  if (url.searchParams.get("mirage-reset") === "1") {
    await reset();
    url.searchParams.delete("mirage-reset");
    history.replaceState(history.state, "", url);
  }
  const initialized = browserKey("initialized");
  await seedLocalCvs();
  const version = localStorage.getItem(initialized);
  if (version === "3") return;
  if (version !== "2" && scenario !== "empty") {
    await seedCvs(version === "1");
    seedWorkspace(version === "1");
  }
  if (scenario !== "empty" && scenario !== "starting-out") seedCompanyLogos();
  localStorage.setItem(initialized, "3");
}
