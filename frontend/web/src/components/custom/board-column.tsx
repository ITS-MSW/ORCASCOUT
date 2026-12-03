// Ported from BoardUI project-board.tsx. Jobs do not have an editable within-stage sort order.
import { useState, useCallback, useRef } from "react";
import {
  AnimatePresence,
  motion,
  useIsPresent,
  useReducedMotion,
} from "motion/react";
import { useDroppable, useDndContext } from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn as cx } from "../../lib/cn";
import type { Job } from "../../data/jobs";
import { ProjectBoardEmptyState } from "../animations/board-empty-art";
import { warmEditor } from "./editor-loader";
export interface ProjectColumn {
  id: string;
  title: string;
  tickets: Job[];
}
const SORT_TRANSITION = {
  duration: 260,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
};
export function TicketCard({
  ticket,
  overlay = false,
}: {
  ticket: Job;
  overlay?: boolean;
}) {
  return (
    <span
      className={cx(
        "job-card relative flex w-full flex-col gap-2 rounded-xl p-3 text-start",
        overlay && "cursor-grabbing",
      )}
    >
      <span className="flex min-h-[22px] items-start justify-between gap-3">
        <span className="company">{ticket.companyName}</span>
      </span>
      <span className="flex w-full flex-col gap-[5px]">
        <strong>{ticket.title}</strong>
        {ticket.location && <span>{ticket.location}</span>}
      </span>
    </span>
  );
}
function SortableTicket({
  ticket,
  columnId,
  onOpen,
}: {
  ticket: Job;
  columnId: string;
  onOpen: (id: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: ticket.id,
    data: {
      type: "ticket",
      ticket,
      columnId,
      getDragDimensions: () => {
        const node = cardRef.current;
        if (!node) return null;
        return {
          layoutWidth: node.offsetWidth,
          renderedWidth: node.getBoundingClientRect().width,
        };
      },
    },
    transition: reduceMotion ? null : SORT_TRANSITION,
    animateLayoutChanges: ({ isSorting, wasDragging }) =>
      isSorting || wasDragging,
  });
  const setCardRef = useCallback(
    (node: HTMLButtonElement | null) => {
      cardRef.current = node;
      setNodeRef(node);
    },
    [setNodeRef],
  );

  return (
    <button
      type="button"
      ref={setCardRef}
      data-job-id={ticket.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cx(
        "block w-full min-w-0 shrink-0 touch-manipulation rounded-xl outline-none focus-visible:ring-[2.5px] focus-visible:ring-border-button-hover",
        isDragging && "opacity-20",
      )}
      {...attributes}
      {...listeners}
      aria-label={`Open ${ticket.title} at ${ticket.companyName}`}
      onFocus={warmEditor}
      onPointerEnter={warmEditor}
      onTouchStart={warmEditor}
      aria-haspopup="dialog"
      onClick={(event) => {
        event.currentTarget.focus();
        onOpen(ticket.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          onOpen(ticket.id);
        } else listeners?.onKeyDown?.(event);
      }}
    >
      {/* Animate inside the measured node so scaling never changes the drop target. */}
      <motion.div
        initial={
          reduceMotion ? false : { opacity: 0, scale: 0.7, filter: "blur(6px)" }
        }
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        transition={{
          duration: reduceMotion ? 0 : 0.32,
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <TicketCard ticket={ticket} />
      </motion.div>
    </button>
  );
}

function TicketPresence({
  ticket,
  columnId,
  onOpen,
}: {
  ticket: Job;
  columnId: string;
  onOpen: (id: string) => void;
}) {
  const isPresent = useIsPresent();
  const reduceMotion = useReducedMotion();
  const { measureDroppableContainers } = useDndContext();
  const transition = {
    duration: reduceMotion ? 0 : 0.32,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { height: 0, paddingBottom: 0 }}
      animate={{ height: "auto", paddingBottom: 6 }}
      exit={{ height: 0, paddingBottom: 0 }}
      transition={transition}
      // The cards keep their own size while this slot resizes, so their
      // ResizeObservers cannot detect the changing positions of their siblings.
      onUpdate={() => measureDroppableContainers([])}
      onAnimationComplete={() => measureDroppableContainers([])}
      className="relative shrink-0 pb-1.5"
      aria-hidden={!isPresent || undefined}
      inert={!isPresent}
    >
      <motion.div
        initial={false}
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        exit={{
          opacity: 0,
          scale: reduceMotion ? 1 : 0.7,
          filter: reduceMotion ? "blur(0px)" : "blur(6px)",
        }}
        transition={transition}
      >
        {isPresent ? (
          <SortableTicket ticket={ticket} columnId={columnId} onOpen={onOpen} />
        ) : (
          // Unregister the old sortable immediately; only its visual ghost remains.
          <div className="pointer-events-none opacity-20">
            <TicketCard ticket={ticket} overlay />
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

export function BoardColumn({
  column,
  onOpen,
}: {
  column: ProjectColumn;
  onOpen: (id: string) => void;
}) {
  const [scrollFade, setScrollFade] = useState(0);
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: { type: "column", columnId: column.id },
  });

  return (
    <section
      ref={setNodeRef}
      data-stage={column.id}
      id={`stage-${column.id}`}
      aria-label={column.title}
      className={cx(
        "relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden board-column rounded-2xl bg-background-secondary-default pt-3",
        "ring-2 ring-inset ring-transparent transition-[box-shadow,background-color] duration-150 ease-out",
        isOver && "bg-background-secondary-hover ring-border-button-hover",
      )}
    >
      <div className="flex h-5 shrink-0 items-center justify-between px-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <i className="stage-mark" aria-hidden />
          <h2 className="truncate text-body-medium text-text-primary">
            <a
              href={`#stage-${encodeURIComponent(column.id)}`}
              onKeyDown={(event) => {
                if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                const stage = event.currentTarget.closest("[data-stage]");
                const next = event.key === "ArrowRight"
                  ? stage?.nextElementSibling
                  : stage?.previousElementSibling;
                const heading = next?.querySelector<HTMLAnchorElement>("h2 a");
                if (heading) {
                  event.preventDefault();
                  heading.focus();
                }
              }}
            >
              {column.title}
            </a>
          </h2>
          <span className="count">{column.tickets.length}</span>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        {/* Keep the items reference stable during pointer updates so reorder transitions stay enabled. */}
        <SortableContext
          items={column.tickets}
          strategy={verticalListSortingStrategy}
        >
          <section
            aria-label={`${column.title} tickets`}
            onScroll={(event) =>
              setScrollFade(
                Math.min(1, Math.max(0, event.currentTarget.scrollTop) / 24),
              )
            }
            className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto overscroll-y-contain px-1.5 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-button-hover"
          >
            <AnimatePresence initial={false}>
              {column.tickets.map((ticket) => (
                <TicketPresence
                  key={ticket.id}
                  ticket={ticket}
                  columnId={column.id}
                  onOpen={onOpen}
                />
              ))}
            </AnimatePresence>
          </section>
        </SortableContext>
        {/* Fade each layer separately: parent opacity creates a backdrop root that hides the cards from the blur. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6"
        >
          <div
            className="absolute inset-0 backdrop-blur-[1px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
            style={{ opacity: scrollFade }}
          />
          <div
            className="absolute inset-x-0 top-0 h-4 backdrop-blur-[4px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
            style={{ opacity: scrollFade }}
          />
          <div
            className={cx(
              "absolute inset-0 bg-linear-to-b to-transparent",
              isOver
                ? "from-background-secondary-hover"
                : "from-background-secondary-default",
            )}
            style={{ opacity: scrollFade }}
          />
        </div>
      </div>
      <AnimatePresence>
        {column.tickets.length === 0 ? (
          <ProjectBoardEmptyState key="empty" />
        ) : null}
      </AnimatePresence>
    </section>
  );
}
