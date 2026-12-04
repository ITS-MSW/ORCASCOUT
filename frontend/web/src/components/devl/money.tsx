// Adapted from Devl Money's overview and interactive balance chart.
import NumberFlow from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useId,
  useState,
} from "react";
import { stages, stageName, type Job } from "../../data/jobs";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

const easeOut = [0.23, 1, 0.32, 1] as const;
const options = [
  { value: "all", label: "All stages" },
  ...stages.map((value) => ({ value, label: stageName(value) })),
];

function dateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function ApplicationOverview({ jobs }: { jobs: Job[] }) {
  const [stage, setStage] = useState("all");
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const nextDay = new Date(today);
    nextDay.setHours(24, 0, 0, 0);
    const timer = window.setTimeout(
      () => setToday(new Date()),
      Math.max(0, nextDay.getTime() - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [today]);
  const counts = new Map<string, number>();
  for (const job of jobs) {
    if (stage !== "all" && job.status !== stage) continue;
    const key = dateKey(new Date(job.createdAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const series = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(today);
    day.setDate(day.getDate() - 29 + index);
    return counts.get(dateKey(day)) ?? 0;
  });
  return (
    <section
      aria-label="Application activity"
      className="@container min-w-0 overflow-hidden rounded-3xl border bg-card p-1.5"
    >
      <div className="rounded-[1.125rem] bg-accent pt-4 @lg:pt-5 dark:bg-accent/45">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 @lg:px-5">
          <h2 className="text-base font-semibold tracking-tight @lg:text-lg">
            Application activity
          </h2>
          <div className="w-36 max-w-full">
            <Select
              items={options}
              value={stage}
              onValueChange={(value) => {
                if (value) setStage(value);
              }}
            >
              <SelectTrigger aria-label="Chart stage">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>
        </div>
        <div className="mt-3 flex flex-col items-start gap-0.5 px-4 @lg:px-5">
          <NumberFlow
            className="text-5xl leading-none font-semibold tracking-tight tabular-nums @lg:text-6xl"
            value={series.reduce((a, b) => a + b, 0)}
          />
          <p className="text-sm text-accent-foreground">
            Added in the last 30 days
          </p>
        </div>
        <BalanceChart series={series} today={dateKey(today)} />
      </div>
      <details className="px-3 py-2 text-sm text-muted-foreground @lg:px-4">
        <summary className="cursor-pointer">Daily counts</summary>
        <table className="mt-2 w-full text-start tabular-nums">
          <tbody>
            {series.map((count, index) => {
              const date = new Date(today);
              date.setDate(date.getDate() - 29 + index);
              return (
                <tr key={index}>
                  <th scope="row" className="text-start font-normal">
                    {date.toLocaleDateString()}
                  </th>
                  <td className="text-end">{count}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function BalanceChart({ series, today }: { series: number[]; today: string }) {
  const reduce = useReducedMotion();
  const gid = `bal-${useId().replace(/:/g, "")}`;
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 120;
  const pad = 10;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || 1;
  const x = (i: number) => (i / (series.length - 1)) * W;
  const y = (v: number) => pad + (1 - (v - min) / span) * (H - pad - 30);
  const line = series
    .map((v, i) => {
      const px = x(i).toFixed(1);
      const py = y(v).toFixed(1);
      if (!i) return `M${px} ${py}`;
      const cx = ((x(i - 1) + x(i)) / 2).toFixed(1);
      return `C${cx} ${y(series[i - 1]).toFixed(1)} ${cx} ${py} ${px} ${py}`;
    })
    .join(" ");
  const area = `${line} L${W} ${H} L0 ${H} Z`;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(
      ((e.clientX - r.left) / r.width) * (series.length - 1),
    );
    setHover(Math.max(0, Math.min(series.length - 1, i)));
  };
  const dateFor = (i: number) => {
    const d = new Date(`${today}T12:00:00`);
    d.setDate(d.getDate() - (series.length - 1 - i));
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const morph = reduce ? { duration: 0 } : { duration: 0.45, ease: easeOut };
  const hi = hover ?? null;

  return (
    <div className="relative mx-3 mt-3 h-32 overflow-hidden text-accent-foreground @lg:h-36">
      <svg
        aria-label="Applications added over the last 30 days"
        className="absolute inset-0 size-full touch-pan-y overflow-visible"
        onPointerLeave={() => setHover(null)}
        onPointerMove={onMove}
        preserveAspectRatio="none"
        role="img"
        viewBox={`0 0 ${W} ${H}`}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.1" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path
          animate={{ d: area }}
          fill={`url(#${gid})`}
          initial={false}
          transition={morph}
        />
        <motion.path
          animate={{ d: line }}
          fill="none"
          initial={false}
          stroke="currentColor"
          strokeLinejoin="round"
          strokeOpacity={0.8}
          strokeWidth={1.75}
          transition={morph}
          vectorEffect="non-scaling-stroke"
        />
        {hi !== null && (
          <line
            stroke="currentColor"
            strokeDasharray="3 3"
            strokeOpacity={0.3}
            vectorEffect="non-scaling-stroke"
            x1={x(hi)}
            x2={x(hi)}
            y1={0}
            y2={H}
          />
        )}
      </svg>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-2 bottom-2 flex justify-between text-[11px] text-accent-foreground/80 tabular-nums"
      >
        <span>{dateFor(0)}</span>
        <span>{dateFor(Math.floor((series.length - 1) / 2))}</span>
        <span>Today</span>
      </div>
      {hi !== null && (
        <>
          <span
            aria-hidden
            className="pointer-events-none absolute left-(--point-x) top-(--point-y) size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-card"
            style={
              {
                "--point-x": `${(hi / (series.length - 1)) * 100}%`,
                "--point-y": `${(y(series[hi]) / H) * 100}%`,
              } as CSSProperties
            }
          />
          <span
            className="pointer-events-none absolute left-(--label-x) top-1 rounded-md border bg-popover px-2 py-1 text-xs shadow-xs/5"
            style={
              {
                "--label-x": `clamp(0.5rem, calc(${(hi / (series.length - 1)) * 100}% - 3.5rem), calc(100% - 7.5rem))`,
              } as CSSProperties
            }
          >
            <span className="text-muted-foreground">{dateFor(hi)}</span>{" "}
            <span className="font-medium tabular-nums">
              {series[hi].toLocaleString()}
            </span>
          </span>
        </>
      )}
    </div>
  );
}
