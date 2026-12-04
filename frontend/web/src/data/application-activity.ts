import type { Job } from "./jobs";

export const activityDays = 60;

export function applicationActivity(jobs: readonly Pick<Job, "createdAt" | "status">[], stage: string, today: Date) {
  const days = Array.from({ length: activityDays }, (_, index) => ({
    date: new Date(today.getFullYear(), today.getMonth(), today.getDate() - (activityDays - 1) + index),
    count: 0,
  }));
  const byDate = new Map(days.map((day) => [day.date.getTime(), day]));
  for (const job of jobs) {
    if (stage !== "all" && job.status !== stage) continue;
    const localDay = new Date(job.createdAt);
    const bucket = byDate.get(localDay.setHours(0, 0, 0, 0));
    if (bucket) bucket.count += 1;
  }
  return days;
}
