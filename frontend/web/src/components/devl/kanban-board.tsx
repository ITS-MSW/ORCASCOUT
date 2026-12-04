import { CompanyAvatar } from "../custom/company-avatar";
// Adapted from https://devl.dev/r/kanban-board.json. Application order is owned by the Jobs query.
import {
  LayoutGroup,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionStyle,
} from "motion/react";
import {
  type KeyboardEvent,
  type PointerEvent,
  useId,
  useRef,
  useState,
} from "react";
import { GripVertical } from "@keyline-icons/react/duotone";
import { stageName, type Job } from "../../data/jobs";
import { cn } from "@/lib/utils";

import {
  JobActionEffect,
  StageCount,
  stageAppearance,
  type JobFeedback,
} from "./jobs-pipeline";

const spring = { type: "spring", stiffness: 520, damping: 40 } as const;
const glide = { type: "spring", stiffness: 380, damping: 39 } as const;

type JobCard = Job & { companyWebsite?: string };

function CardBody({ job }: { job: JobCard }) {
  return (
    <span className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5">
      <CompanyAvatar
        name={job.companyName}
        website={job.companyWebsite}
        className="mt-0.5 size-7 rounded-lg text-xs"
      />
      <span className="min-w-0 wrap-anywhere">
        <span className="block text-pretty text-sm font-medium leading-snug">
          {job.title}
        </span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {job.companyName}
        </span>
        {job.location && (
          <span className="mt-1 block text-xs text-muted-foreground">
            {job.location}
          </span>
        )}
      </span>
    </span>
  );
}
interface DragState {
  id: string;
  width: number;
  height: number;
  over: string;
  dropping: boolean;
}

export interface JobsViewProps {
  jobs: JobCard[];
  columns: string[];
  feedback: JobFeedback | null;
  onOpen: (id: string) => void;
}

export function KanbanBoard({
  columns,
  feedback,
  jobs,
  onOpen,
  onMove,
  busy,
}: JobsViewProps & {
  onMove: (id: string, status: string) => void;
  busy: boolean;
}) {
  const groupId = useId();
  const reduce = useReducedMotion();
  const [drag, setDrag] = useState<DragState | null>(null);
  const [keyboardMove, setKeyboardMove] = useState<{
    id: string;
    stage: string;
  } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLElement>(null);
  const columnRefs = useRef<Record<string, HTMLElement | null>>({});
  const listRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pending = useRef<{
    id: string;
    x: number;
    y: number;
    el: HTMLElement;
    pointerId: number;
  } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const grab = useRef({ dx: 0, dy: 0 });
  const justDragged = useRef(false);
  const ox = useMotionValue(0);
  const oy = useMotionValue(0);
  const overlayX = useTransform(ox, (v) => v + "px");
  const overlayY = useTransform(oy, (v) => v + "px");

  const cancelDrag = () => {
    pending.current = null;
    dragRef.current = null;
    setDrag(null);
  };
  function onCardKeyDown(event: KeyboardEvent<HTMLButtonElement>, job: Job) {
    if (busy) return;
    if (event.key === "Escape") {
      setKeyboardMove(null);
      setAnnouncement("Move canceled.");
      return;
    }
    if (
      event.key === " " ||
      (keyboardMove?.id === job.id && event.key === "Enter")
    ) {
      event.preventDefault();
      if (keyboardMove?.id === job.id) {
        if (keyboardMove.stage !== job.status)
          onMove(job.id, keyboardMove.stage);
        setKeyboardMove(null);
      } else {
        setKeyboardMove({ id: job.id, stage: job.status });
        setAnnouncement(
          "Use the arrow keys to choose a stage, then Space to move.",
        );
      }
      return;
    }
    const picked = keyboardMove?.id === job.id;
    if (
      (!picked && !event.shiftKey) ||
      !["ArrowRight", "ArrowLeft"].includes(event.key)
    )
      return;
    event.preventDefault();
    const index = columns.indexOf(picked ? keyboardMove.stage : job.status);
    const next = columns[index + (event.key === "ArrowRight" ? 1 : -1)];
    if (!next) return;
    if (picked) {
      setKeyboardMove({ id: job.id, stage: next });
      setAnnouncement(stageName(next));
      columnRefs.current[next]?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    } else onMove(job.id, next);
  }
  const onCardPointerDown = (event: PointerEvent<HTMLElement>, id: string) => {
    if (busy || event.button !== 0 || dragRef.current) return;
    const fromHandle = (event.target as HTMLElement).closest(
      "[data-drag-handle]",
    );
    if (event.pointerType !== "mouse" && !fromHandle) return;
    const el = (event.currentTarget as HTMLElement).closest<HTMLElement>(
      "[data-task-id]",
    );
    if (!el) return;
    pending.current = {
      id,
      x: event.clientX,
      y: event.clientY,
      el,
      pointerId: event.pointerId,
    };
    if (fromHandle) beginDrag(event.clientX, event.clientY);
  };

  const beginDrag = (clientX: number, clientY: number) => {
    const p = pending.current;
    const root = rootRef.current;
    if (!p || !root) return;
    const rootRect = root.getBoundingClientRect();
    const rect = p.el.getBoundingClientRect();
    grab.current = { dx: clientX - rect.left, dy: clientY - rect.top };
    ox.set(rect.left - rootRect.left);
    oy.set(rect.top - rootRect.top);
    const task = jobs.find((t) => t.id === p.id);
    const state: DragState = {
      id: p.id,
      width: rect.width,
      height: rect.height,
      over: task?.status ?? "",
      dropping: false,
    };
    dragRef.current = state;
    setDrag(state);
    try {
      root.setPointerCapture(p.pointerId);
    } catch {
      cancelDrag();
    }
  };

  const hitTest = (clientX: number, clientY: number) => {
    let best: string | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const col of columns) {
      const el = columnRefs.current[col];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const distance =
        clientX < r.left
          ? r.left - clientX
          : clientX > r.right
            ? clientX - r.right
            : 0;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = col;
      }
    }
    const list = best ? listRefs.current[best] : null;
    if (!best || !list) return;
    const listRect = list.getBoundingClientRect();
    if (clientY > listRect.bottom - 36) list.scrollTop += 10;
    else if (clientY < listRect.top + 24) list.scrollTop -= 10;
    const column = best;
    if (dragRef.current && dragRef.current.over !== column) {
      dragRef.current = { ...dragRef.current, over: column };
      setDrag(dragRef.current);
    }
  };

  const onRootPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const p = pending.current;
    if (!p || p.pointerId !== event.pointerId) return;
    if (!dragRef.current) {
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < 5) return;
      beginDrag(event.clientX, event.clientY);
    }
    const d = dragRef.current;
    const root = rootRef.current;
    if (!d || d.dropping || !root) return;
    const rootRect = root.getBoundingClientRect();
    ox.set(event.clientX - rootRect.left - grab.current.dx);
    oy.set(event.clientY - rootRect.top - grab.current.dy);
    const scroller = scrollerRef.current;
    if (scroller) {
      const r = scroller.getBoundingClientRect();
      if (event.clientX > r.right - 48) scroller.scrollLeft += 14;
      else if (event.clientX < r.left + 48) scroller.scrollLeft -= 14;
    }
    hitTest(event.clientX, event.clientY);
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (pending.current?.pointerId !== event.pointerId) return;
    const d = dragRef.current;
    pending.current = null;
    if (!d || d.dropping) return;
    justDragged.current = true;
    setTimeout(() => {
      justDragged.current = false;
    }, 0);
    const root = rootRef.current;
    if (root) {
      const rect = root.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
        return cancelDrag();
    }
    const placeholder = root?.querySelector<HTMLElement>("[data-placeholder]");
    const finish = () => {
      dragRef.current = null;
      setDrag(null);
      const task = jobs.find((job) => job.id === d.id);
      if (task && task.status !== d.over) onMove(task.id, d.over);
    };
    if (!root || !placeholder || reduce) return finish();
    const rootRect = root.getBoundingClientRect();
    const rect = placeholder.getBoundingClientRect();
    dragRef.current = { ...d, dropping: true };
    setDrag(dragRef.current);
    Promise.all([
      animate(ox, rect.left - rootRect.left, glide),
      animate(oy, rect.top - rootRect.top, glide),
    ]).then(finish);
  };

  const dragged = drag && jobs.find((job) => job.id === drag.id);
  return (
    <LayoutGroup id={groupId}>
      <div
        className={cn(
          "relative isolate flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden rounded-2xl border bg-card",
          drag && "cursor-grabbing select-none",
        )}
        onPointerCancel={cancelDrag}
        onPointerLeave={() => {
          if (!dragRef.current) pending.current = null;
        }}
        onPointerMove={onRootPointerMove}
        onPointerUp={endDrag}
        ref={rootRef}
      >
        <motion.section
          aria-label="Application board columns"
          tabIndex={0}
          className="board-scroll flex min-h-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain p-2 focus-visible:outline-ring [scrollbar-width:none]"
          layoutScroll
          ref={scrollerRef}
        >
          {columns.map((col) => {
            const { icon: Icon, tone, description } = stageAppearance(col);
            const colTasks = jobs.filter(
              (job) => (drag?.id === job.id ? drag.over : job.status) === col,
            );
            const isOver = (drag?.over ?? keyboardMove?.stage) === col;
            return (
              <section
                aria-label={stageName(col)}
                data-stage={col}
                className={cn(
                  "flex h-full w-[min(280px,82vw)] shrink-0 snap-start flex-col rounded-2xl bg-muted/50 dark:bg-muted/30 transition-colors duration-150 lg:w-[max(16rem,calc((100%-1.5rem)/4))]",
                  isOver &&
                    (col === "offer"
                      ? "bg-success/10 dark:bg-success/10"
                      : "bg-accent dark:bg-accent/70"),
                )}
                key={col}
                ref={(el) => {
                  columnRefs.current[col] = el;
                }}
              >
                <header className="flex items-start gap-2.5 px-3 pt-3 pb-2.5">
                  <Icon
                    aria-hidden
                    className={cn("mt-0.5 size-4 shrink-0", tone)}
                  />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="flex items-baseline gap-2 text-sm font-medium">
                      {stageName(col)} <StageCount count={colTasks.length} />
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {description}
                    </p>
                  </div>
                </header>
                <motion.div
                  className="relative min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] px-1.5 pb-1.5"
                  layoutScroll
                  ref={(el) => {
                    listRefs.current[col] = el;
                  }}
                >
                  <div className={"flex flex-col gap-2"}>
                    {colTasks.map((task) =>
                      task.id === drag?.id ? (
                        <motion.div
                          className="h-(--placeholder-h) rounded-xl border-2 border-foreground/16 border-dashed bg-background/50"
                          data-placeholder=""
                          data-task-id={task.id}
                          key={task.id}
                          layout="position"
                          layoutId={task.id}
                          style={
                            {
                              "--placeholder-h": drag.height + "px",
                            } as MotionStyle
                          }
                          transition={reduce ? { duration: 0 } : spring}
                        />
                      ) : (
                        <motion.div
                          animate={{ opacity: 1, scale: 1 }}
                          className="group relative min-w-0 w-full"
                          data-task-id={task.id}
                          initial={{ opacity: 0, scale: 0.96 }}
                          key={task.id}
                          layout="position"
                          layoutId={task.id}
                          transition={reduce ? { duration: 0 } : spring}
                        >
                          <button
                            aria-describedby={`${groupId}-dnd-help`}
                            className={cn(
                              "relative block w-full cursor-grab rounded-xl border bg-card text-start shadow-xs/5 outline-none transition-[border-color,box-shadow,transform] duration-150 ease-out hover:border-foreground/16 focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing active:scale-[0.97] motion-reduce:active:scale-100",
                              "p-3 ps-3.5",
                              keyboardMove?.id === task.id &&
                                "border-foreground/24 ring-2 ring-ring/24",
                            )}
                            data-card=""
                            data-job-id={task.id}
                            aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight"
                            onClick={() => {
                              if (!justDragged.current) onOpen(task.id);
                            }}
                            onKeyDown={(e) => onCardKeyDown(e, task)}
                            onBlur={() => {
                              if (keyboardMove?.id === task.id)
                                setKeyboardMove(null);
                            }}
                            onPointerDown={(e) => onCardPointerDown(e, task.id)}
                            type="button"
                          >
                            <CardBody job={task} />
                            {feedback?.id === task.id && (
                              <JobActionEffect
                                key={feedback.sequence}
                                offer={feedback.offer}
                              />
                            )}
                          </button>
                          <span
                            aria-hidden
                            className="absolute top-1/2 -left-1 flex h-7 w-4 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 pointer-coarse:opacity-70"
                            data-drag-handle=""
                            onPointerDown={(e) => onCardPointerDown(e, task.id)}
                          >
                            <GripVertical className="size-3.5" />
                          </span>
                        </motion.div>
                      ),
                    )}
                  </div>
                  {colTasks.length === 0 && (
                    <div className="flex h-24 items-center justify-center rounded-md border border-dashed text-muted-foreground text-xs">
                      {drag ? "Drop here" : "No applications"}
                    </div>
                  )}
                </motion.div>
              </section>
            );
          })}
        </motion.section>

        {drag && dragged && (
          <motion.div
            animate={
              drag.dropping
                ? { rotate: 0, scale: 1 }
                : { rotate: 2.5, scale: 1.03 }
            }
            className="pointer-events-none absolute top-0 left-0 z-40 w-(--drag-w) [translate:var(--drag-x)_var(--drag-y)]"
            initial={{ rotate: 0, scale: 1 }}
            style={
              {
                "--drag-x": overlayX,
                "--drag-y": overlayY,
                "--drag-w": drag.width + "px",
              } as MotionStyle
            }
            transition={reduce ? { duration: 0 } : spring}
          >
            <div
              className={cn(
                "rounded-xl border border-foreground/16 bg-card shadow-lg/8 ring-4 ring-foreground/4",
                "p-3 ps-3.5",
              )}
            >
              <CardBody job={dragged} />
            </div>
          </motion.div>
        )}

        <p className="sr-only" id={`${groupId}-dnd-help`}>
          Enter opens details. Space picks up an application. Use left and right
          arrows to choose a stage, then Space to drop or Escape to cancel.
        </p>
        <output className="sr-only">{announcement}</output>
      </div>
    </LayoutGroup>
  );
}
