/** Board stages in column order. Jobs store one of these values as `status`. */
export const stages = [
  "saved",
  "applied",
  "interview",
  "offer",
  "rejected",
  "ghosted",
  "archived",
] as const;

export type Stage = (typeof stages)[number];

export const isStage = (value: unknown): value is Stage =>
  typeof value === "string" && (stages as readonly string[]).includes(value);

/** Work arrangements stored as `remoteType`, keyed by their stored value. */
export const arrangements = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
} as const;

export type Arrangement = keyof typeof arrangements;

/** Map a stored value or a display label (e.g. an import result) to its stored value. */
export function arrangementKey(value: string | undefined): Arrangement | undefined {
  const text = value?.trim().toLowerCase().replace(/[\s_-]/g, "");
  if (!text) return;
  return (Object.keys(arrangements) as Arrangement[]).find(
    (key) => key === text || arrangements[key].toLowerCase().replace("-", "") === text,
  );
}
