import { CompanyAvatar } from "../custom/company-avatar";
import { JobActionEffect, StageCount, stageAppearance } from "./jobs-pipeline";
// Stage groups, collapsible headers and animated rows from https://devl.dev/r/issue-tracker.json.
import { useId, useState, type KeyboardEvent } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
} from "motion/react";
import { CaretDown } from "@keyline-icons/react/duotone";
import { cn } from "@/lib/utils";
import { stageName } from "../../data/jobs";
import type { JobsViewProps } from "./kanban-board";

const glide = { type: "spring", stiffness: 500, damping: 44 } as const;
const date = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function moveCursor(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!["ArrowDown", "ArrowUp", "j", "k"].includes(event.key)) return;
  const list = event.currentTarget.closest("section[aria-label]");
  const rows = Array.from(
    list?.querySelectorAll<HTMLButtonElement>("button[data-job-id]") ?? [],
  );
  const direction = ["j", "ArrowDown"].includes(event.key) ? 1 : -1;
  rows[rows.indexOf(event.currentTarget) + direction]?.focus();
  event.preventDefault();
}

export function IssueTracker({
  jobs,
  columns,
  onOpen,
  feedback,
}: JobsViewProps) {
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const id = useId();
  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Applications list"
        className="@container relative min-h-0 flex-1 overflow-y-auto rounded-2xl border bg-card [scrollbar-width:thin]"
      >
        <LayoutGroup id={id}>
          {columns.map((stage) => {
            const { icon: Icon, tone, description } = stageAppearance(stage);
            const items = jobs.filter((job) => job.status === stage);
            const isCollapsed = collapsed.has(stage);
            return (
              <div key={stage}>
                <h2 className="sticky top-0 z-10 flex h-9 items-center gap-2 border-b bg-muted ps-3 pe-2 @lg:ps-4">
                  <button
                    aria-expanded={!isCollapsed}
                    className="flex cursor-pointer items-center gap-2 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() =>
                      setCollapsed((c) => {
                        const next = new Set(c);
                        if (next.has(stage)) next.delete(stage);
                        else next.add(stage);
                        return next;
                      })
                    }
                    type="button"
                  >
                    <CaretDown
                      className={cn(
                        "size-3.5 text-muted-foreground transition-transform duration-200",
                        isCollapsed && "-rotate-90",
                      )}
                    />
                    <Icon aria-hidden className={cn("size-4", tone)} />
                    <span className="text-[13px] font-medium">
                      {stageName(stage)}
                    </span>
                    <StageCount count={items.length} />
                    <span className="hidden text-xs font-normal text-muted-foreground @lg:inline">
                      {description}
                    </span>
                  </button>
                </h2>
                {!isCollapsed && (
                  <ul>
                    <AnimatePresence initial={false}>
                      {items.map((job) => (
                        <motion.li
                          key={job.id}
                          layout="position"
                          layoutId={job.id}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{
                            layout: glide,
                            opacity: { duration: 0.15 },
                          }}
                        >
                          <button
                            type="button"
                            data-job-id={job.id}
                            onKeyDown={moveCursor}
                            onClick={() => onOpen(job.id)}
                            className="group/row relative flex min-h-10 w-full cursor-pointer items-center gap-2.5 border-b border-border/60 ps-3 pe-3 py-1.5 text-start outline-none hover:bg-accent/50 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @lg:ps-4"
                          >
                            {feedback?.id === job.id && (
                              <JobActionEffect
                                key={feedback.sequence}
                                offer={feedback.offer}
                              />
                            )}
                            <CompanyAvatar
                              name={job.companyName}
                              website={job.companyWebsite}
                              className="size-6 rounded-md text-[10px]"
                            />
                            <span className="grid min-w-0 flex-1 gap-x-3 @lg:grid-cols-2">
                              <span className="truncate text-sm font-medium">
                                {job.title}
                              </span>
                              <span className="truncate text-xs text-muted-foreground @lg:self-center">
                                {job.companyName}
                              </span>
                            </span>
                            <span className="hidden min-w-0 flex-1 truncate text-xs text-muted-foreground @2xl:block">
                              {job.location}
                            </span>
                            <time
                              dateTime={new Date(job.createdAt).toISOString()}
                              className="hidden shrink-0 text-end text-xs text-muted-foreground tabular-nums @xl:block"
                            >
                              {date.format(job.createdAt)}
                            </time>
                          </button>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                    {!items.length && (
                      <li className="px-4 py-2 text-xs text-muted-foreground">
                        No applications
                      </li>
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </LayoutGroup>
      </section>
    </MotionConfig>
  );
}
