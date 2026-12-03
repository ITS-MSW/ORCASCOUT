export const mirageEnabled = import.meta.env.DEV && import.meta.env.VITE_MIRAGE === "true";

const scenarioNames = ["populated", "interview-week", "starting-out", "empty", "loading", "error"] as const;
type Scenario = typeof scenarioNames[number];

function scenarioForTab(): Scenario {
  if (!mirageEnabled) return "populated";
  const requested = new URLSearchParams(location.search).get("mirage");
  const key = "orcascout.mirage.scenario";
  const selected = scenarioNames.find((value) => value === requested);
  if (selected) sessionStorage.setItem(key, selected);
  return selected ?? scenarioNames.find((value) => value === sessionStorage.getItem(key)) ?? "populated";
}

export const scenario = scenarioForTab();

export function browserKey(key: string) {
  return mirageEnabled ? `orcascout.mirage.v1.${scenario}.${key}` : key;
}

export async function beforeBrowserRead() {
  if (!mirageEnabled) return;
  if (scenario === "error") throw new Error("Could not load workspace data.");
  if (scenario === "loading") await new Promise((resolve) => setTimeout(resolve, 2500));
}
