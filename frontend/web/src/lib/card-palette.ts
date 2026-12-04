export const coverTints = [
  "bg-chart-1/18 dark:bg-chart-1/22",
  "bg-success/18 dark:bg-success/22",
  "bg-accent",
  "bg-info/16 dark:bg-info/22",
  "bg-destructive/12 dark:bg-destructive/18",
  "bg-muted",
];

export function paletteIndex(key: string, count: number) {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return hash % count;
}
