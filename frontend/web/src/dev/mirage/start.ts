import { browserKey, scenario } from "../../lib/browser-workspace";
import { browserCvs } from "../../data/cv-files";
import { createdAt, directory, jobs, profile, templates } from "./fixtures";
import sampleCv from "./sample-cv.pdf?raw";

const initial = [
  ["orcascout.local-board.v1", jobs],
  ["orcascout.local-directory.v1", directory],
  ["orcascout.templates.v1", templates],
  ["orcascout.profile.v1", profile],
] as const;

async function reset() {
  const db = indexedDB.deleteDatabase(browserKey("orcascout-cv-library"));
  await new Promise<void>((resolve, reject) => {
    db.onsuccess = () => resolve();
    db.onerror = () => reject(db.error);
    db.onblocked = () => reject(new Error("Close other tabs using this workspace and retry."));
  });
  for (const [key] of initial) localStorage.removeItem(browserKey(key));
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
  if (localStorage.getItem(initialized)) return;
  if (scenario !== "empty") {
    const file = new File([sampleCv], "sam-vale-cv.pdf", { type: "application/pdf" });
    await browserCvs.add(file, "Product design CV", { id: "cv-sam-vale", createdAt });
    for (const [key, value] of initial) localStorage.setItem(browserKey(key), JSON.stringify(value));
  }
  localStorage.setItem(initialized, "1");
}
