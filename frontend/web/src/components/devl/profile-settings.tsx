// Devl Profile Settings, bound to OrcaScout's account fields.
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import type { ProfileFields } from "../../data/profile";

const easeOut = [0.23, 1, 0.32, 1] as const;

function useUnwrappedAngle(angle: number | null) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (angle === null) return;
    if (last.current === null || reduce) {
      last.current = angle;
      mv.set(angle);
      return;
    }
    const delta = ((((angle - last.current) % 360) + 540) % 360) - 180;
    last.current += delta;
    const controls = animate(mv, last.current, {
      type: "spring",
      stiffness: 140,
      damping: 18,
    });
    return () => controls.stop();
  }, [angle, reduce, mv]);
  return mv;
}

function MiniClock({
  hours,
  minutes,
}: {
  hours: number | null;
  minutes: number | null;
}) {
  const ready = hours !== null && minutes !== null;
  const hour = useUnwrappedAngle(
    ready ? (hours % 12) * 30 + minutes * 0.5 : null,
  );
  const minute = useUnwrappedAngle(ready ? minutes * 6 : null);
  const night = ready && (hours < 7 || hours >= 19);
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full border shadow-xs/5 transition-colors duration-300",
        night
          ? "border-border bg-foreground text-background"
          : "bg-background text-foreground",
      )}
    >
      <motion.span
        className={cn(
          "absolute bottom-1/2 left-[calc(50%-1px)] h-2 w-0.5 origin-bottom rounded-full bg-current transition-opacity",
          ready ? "opacity-100" : "opacity-0",
        )}
        style={{ rotate: hour }}
      />
      <motion.span
        className={cn(
          "absolute bottom-1/2 left-[calc(50%-0.75px)] h-3 w-[1.5px] origin-bottom rounded-full bg-current transition-opacity",
          ready ? "opacity-100" : "opacity-0",
        )}
        style={{ rotate: minute }}
      />
      <span className="absolute size-1 rounded-full bg-current" />
    </span>
  );
}

function DirtyDot({ show }: { show: boolean }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.span
          animate={{ opacity: 1, scale: 1 }}
          className="size-1.5 rounded-full bg-warning"
          exit={{ opacity: 0, scale: 0.5 }}
          initial={{ opacity: 0, scale: 0.5 }}
          transition={{ duration: 0.16, ease: easeOut }}
        >
          <span className="sr-only">Edited</span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function Field({
  label,
  help,
  htmlFor,
  dirty,
  aside,
  children,
}: {
  label: string;
  help?: string;
  htmlFor?: string;
  dirty?: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <label className="font-medium text-sm" htmlFor={htmlFor}>
              {label}
            </label>
            <DirtyDot show={Boolean(dirty)} />
          </span>
          {help && (
            <span className="text-pretty text-muted-foreground text-xs">
              {help}
            </span>
          )}
        </div>
        {aside}
      </div>
      {children}
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10">
      <h2 className="font-medium text-sm">{title}</h2>
      {description && (
        <p className="text-pretty text-muted-foreground text-sm">
          {description}
        </p>
      )}
      {children}
    </section>
  );
}

export function ProfileSettings({
  initial,
  formId,
  saving,
  onSave,
}: {
  initial: ProfileFields;
  formId: string;
  saving: boolean;
  onSave: (value: ProfileFields) => Promise<void>;
}) {
  const [draft, setDraft] = useState(initial);
  const [skill, setSkill] = useState("");
  const [now, setNow] = useState(() => new Date());
  const id = useId();
  const zones = [
    ...new Set(
      ["UTC", initial.timezone, ...Intl.supportedValuesOf("timeZone")].filter(
        Boolean,
      ),
    ),
  ];
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  let time = "";
  try {
    time = new Intl.DateTimeFormat("en-GB", {
      timeZone: draft.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(now);
  } catch {
    /* Historical account records may have an unsupported timezone. */
  }
  const [hours, minutes] = time.split(":").map(Number);
  function set<K extends keyof ProfileFields>(key: K, value: ProfileFields[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }
  function withSkill() {
    const value = skill.trim();
    return value &&
      !draft.skills.some((item) => item.toLowerCase() === value.toLowerCase())
      ? [...draft.skills, value]
      : draft.skills;
  }
  function addSkill() {
    set("skills", withSkill());
    setSkill("");
  }
  return (
    <form
      id={formId}
      className="@container max-w-3xl"
      onSubmit={async (event) => {
        event.preventDefault();
        if (saving) return;
        const updated = {
          ...draft,
          title: draft.title.trim(),
          skills: withSkill(),
        };
        try {
          await onSave(updated);
          setDraft(updated);
          setSkill("");
        } catch {
          /* The owner reports save failures. */
        }
      }}
    >
      <fieldset disabled={saving} className="min-w-0">
        <Section title="Professional profile">
          <div className="mt-4 grid gap-5">
            <Field
              htmlFor={id + "-role"}
              label="Job title"
              dirty={draft.title !== initial.title}
            >
              <Input
                id={id + "-role"}
                value={draft.title}
                placeholder="Product designer"
                required
                pattern={".*\\S.*"}
                title="Enter a job title."
                onChange={(e) => set("title", e.target.value)}
              />
            </Field>
            <Field
              htmlFor={id + "-skill"}
              label="Skills"
              dirty={
                skill.trim().length > 0 ||
                draft.skills.join("\n") !== initial.skills.join("\n")
              }
            >
              <div className="flex gap-2">
                <Input
                  id={id + "-skill"}
                  value={skill}
                  placeholder="Add a skill, such as prototyping"
                  onChange={(e) => setSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSkill();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addSkill}
                  disabled={!skill.trim()}
                >
                  Add skill
                </Button>
              </div>
              <ul className="flex flex-wrap gap-2">
                {draft.skills.map((value) => (
                  <li key={value}>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label={"Remove skill " + value}
                      onClick={() =>
                        set(
                          "skills",
                          draft.skills.filter((s) => s !== value),
                        )
                      }
                    >
                      {value} &times;
                    </Button>
                  </li>
                ))}
              </ul>
            </Field>
          </div>
        </Section>
        <Section title="Time zone">
          <div className="mt-3 rounded-xl border bg-card">
            <div className="grid gap-3 px-4 py-3.5 @lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] @lg:items-center @lg:gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <MiniClock
                  hours={time ? hours : null}
                  minutes={time ? minutes : null}
                />
                <span className="text-sm tabular-nums">
                  {time ? "Local time " + time : "Choose a valid time zone"}
                </span>
                <DirtyDot show={draft.timezone !== initial.timezone} />
              </div>
              <div className="min-w-0">
                <Select
                  items={zones.map((value) => ({
                    value,
                    label: value.replaceAll("_", " "),
                  }))}
                  value={draft.timezone}
                  onValueChange={(value) => {
                    if (value) set("timezone", value);
                  }}
                >
                  <SelectTrigger aria-label="Timezone" size="sm">
                    <SelectValue placeholder="Choose a timezone" />
                  </SelectTrigger>
                  <SelectPopup>
                    {zones.map((value) => (
                      <SelectItem key={value} value={value}>
                        {value.replaceAll("_", " ")}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </div>
            </div>
          </div>
        </Section>
        <Section title="Outreach">
          <div className="mt-4">
            <Field
              label="Default email signature"
              htmlFor={id + "-signature"}
              dirty={draft.defaultSignature !== initial.defaultSignature}
            >
              <Textarea
                id={id + "-signature"}
                rows={3}
                placeholder={"Best regards,\nAlex Morgan"}
                value={draft.defaultSignature}
                onChange={(e) => set("defaultSignature", e.target.value)}
              />
            </Field>
          </div>
        </Section>
      </fieldset>
    </form>
  );
}
