// Accounts CRM registry adaptation: https://devl.dev/r/accounts-crm.json
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { useEffect } from "react";
import {
  Archive,
  Bookmark,
  CalendarDays,
  CircleCheck,
  CircleDashed,
  CircleX,
  Layers,
  Send,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { stages } from "../../data/jobs";

type StageAppearance = { icon: LucideIcon; tone: string; description: string };
const stageStyles = {
  saved: {
    icon: Bookmark,
    tone: "text-muted-foreground",
    description: "Roles you're considering",
  },
  applied: {
    icon: Send,
    tone: "text-info-foreground",
    description: "Applications you've sent",
  },
  interview: {
    icon: CalendarDays,
    tone: "text-warning-foreground",
    description: "Interviews in progress",
  },
  offer: {
    icon: CircleCheck,
    tone: "text-success-foreground",
    description: "Offers you've received",
  },
  rejected: {
    icon: CircleX,
    tone: "text-destructive-foreground",
    description: "Applications that didn't move forward",
  },
  ghosted: {
    icon: CircleDashed,
    tone: "text-muted-foreground",
    description: "Applications that went quiet",
  },
  archived: {
    icon: Archive,
    tone: "text-muted-foreground",
    description: "Applications you've filed away",
  },
} satisfies Record<(typeof stages)[number], StageAppearance>;
const historical: StageAppearance = {
  icon: Layers,
  tone: "text-muted-foreground",
  description: "Applications in this stage",
};
export function stageAppearance(stage: string): StageAppearance {
  return Object.hasOwn(stageStyles, stage)
    ? stageStyles[stage as keyof typeof stageStyles]
    : historical;
}

const ease = [0.23, 1, 0.32, 1] as const;
const burstTones = [
  "bg-success",
  "bg-warning",
  "bg-info",
  "bg-primary",
  "bg-destructive",
  "bg-success",
];
const monogramTones = [
  "bg-info/10 text-info-foreground",
  "bg-accent text-accent-foreground",
  "bg-success/10 text-success-foreground",
  "bg-secondary text-secondary-foreground",
];

function hashIndex(s: string, n: number) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % n;
}

function initials(name: string) {
  return (name.match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase();
}

export function Monogram({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-semibold tracking-tight",
        monogramTones[hashIndex(name, monogramTones.length)],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

function Rolling({
  value,
  format,
  reduce,
}: {
  value: number;
  format: (n: number) => string;
  reduce: boolean;
}) {
  const mv = useMotionValue(value);
  const text = useTransform(mv, format);
  useEffect(() => {
    if (reduce) {
      mv.jump(value);
      return;
    }
    const controls = animate(mv, value, {
      type: "spring",
      stiffness: 160,
      damping: 26,
    });
    return () => controls.stop();
  }, [value, reduce, mv]);
  return (
    <motion.span aria-hidden className="tabular-nums">
      {text}
    </motion.span>
  );
}

const formatCount = (n: number) => String(Math.round(n));
export function StageCount({ count }: { count: number }) {
  const reduce = useReducedMotion();
  return (
    <span className="text-xs font-medium text-muted-foreground tabular-nums">
      <span className="sr-only">{count}</span>
      <Rolling value={count} format={formatCount} reduce={Boolean(reduce)} />
    </span>
  );
}

function Burst({ reduce }: { reduce: boolean }) {
  if (reduce) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2">
      {burstTones.map((tone, i) => {
        const angle = (i / burstTones.length) * Math.PI * 2 - Math.PI / 2;
        return (
          <motion.span
            animate={{
              x: Math.cos(angle) * 15,
              y: Math.sin(angle) * 15,
              opacity: [0, 1, 0],
              scale: [0.6, 1, 0.6],
            }}
            className={cn(
              "absolute -top-[2px] -left-[2px] size-1 rounded-full",
              tone,
            )}
            initial={{ x: 0, y: 0, opacity: 0 }}
            key={i}
            transition={{
              duration: 0.6,
              ease,
              opacity: { duration: 0.6, times: [0, 0.2, 1] },
            }}
          />
        );
      })}
    </span>
  );
}

export type JobFeedback = { id: string; offer: boolean; sequence: number };

export function JobActionEffect({ offer }: { offer: boolean }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <>
      <motion.span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 rounded-[inherit]",
          offer ? "bg-success/12" : "ring-2 ring-info/50 ring-inset",
        )}
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{
          duration: offer ? 1.1 : 1.2,
          ease: "easeOut",
          delay: 0.2,
        }}
      />
      {offer && (
        <span aria-hidden className="pointer-events-none absolute top-3 end-4">
          <Burst reduce={false} />
        </span>
      )}
    </>
  );
}
