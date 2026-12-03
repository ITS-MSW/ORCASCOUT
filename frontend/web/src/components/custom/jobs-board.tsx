import { lazy, Suspense, useState, useRef } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  KeyboardSensor,
  MeasuringStrategy,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  useSuspenseQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Plus, Columns3 } from "@keyline-icons/react/duotone";
import {
  jobsOptions,
  stages,
  type Job,
  type NewJob,
  type BoardStore,
} from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import { createPortal } from "react-dom";
import { useReducedMotion } from "motion/react";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  boardCollisionDetection,
  DROP_TRANSITION,
  DROP_SIDE_EFFECTS,
} from "./board-drag";
import { loadEditor, warmEditor as warm } from "./editor-loader";
import { BoardColumn, TicketCard } from "./board-column";
import { PageHeading } from "./page-heading";

const jobsRoute = getRouteApi("/jobs");
const Editor = lazy(loadEditor);

export function JobsBoard() {
  const { store } = useWorkspace();
  return <Board key={store.scope} store={store} />;
}
function Board({ store }: { store: BoardStore }) {
  const { data: jobs } = useSuspenseQuery(jobsOptions(store));
  const client = useQueryClient();
  const [filter, setFilter] = useState("All stages");
  const { selected } = jobsRoute.useSearch();
  const navigate = jobsRoute.useNavigate();
  const [adding, setAdding] = useState(false);
  const selectedJob = selected
    ? jobs.find((job) => job.id === selected)
    : undefined;
  const editor = adding ? "new" : selectedJob;
  const openJob = (id: string) => void navigate({ search: { selected: id } });
  const [notice, setNotice] = useState("");
  const refresh = () =>
    client.invalidateQueries({ queryKey: jobsOptions(store).queryKey });
  const create = useMutation({
    mutationFn: (draft: NewJob) => store.create(draft),
    onSuccess: refresh,
  });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      store.move(id, status),
    onSuccess: refresh,
  });
  const moveTo = async (id: string, status: string) => {
    await move.mutateAsync({ id, status });
    setNotice("Application moved to " + status + ".");
  };
  const columns = [
    ...new Set([...stages, ...jobs.map((j) => j.status)]),
  ].filter(
    (s) =>
      filter === "All stages" ||
      (filter === "Active"
        ? !["rejected", "ghosted", "archived"].includes(s)
        : ["rejected", "ghosted", "archived"].includes(s)),
  );

  const addButton = useRef<HTMLButtonElement>(null);
  async function closeEditor() {
    const id = editor && editor !== "new" ? editor.id : null;
    setAdding(false);
    if (selected) await navigate({ search: {}, replace: true });
    requestAnimationFrame(() => {
      const card =
        id &&
        document.querySelector<HTMLButtonElement>(
          `button[data-job-id="${CSS.escape(id)}"]:not([inert] *)`,
        );
      (card || addButton.current)?.focus();
    });
  }
  const reduceMotion = useReducedMotion();
  const lastDragEnd = useRef(-Infinity);
  const [drag, setDrag] = useState<{
    job: Job;
    width: number;
    scale: number;
  } | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const projectedMove =
    drag && target
      ? { id: drag.job.id, status: target }
      : move.isPending
        ? move.variables
        : undefined;
  const displayJobs = projectedMove
    ? jobs.map((job) =>
        job.id === projectedMove.id
          ? { ...job, status: projectedMove.status }
          : job,
      )
    : jobs;
  function stageOf(id: string) {
    return columns.includes(id)
      ? id
      : displayJobs.find((job) => job.id === id)?.status;
  }
  function endDrag() {
    lastDragEnd.current = performance.now();
    setDrag(null);
    setTarget(null);
  }
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  return (
    <>
      <PageHeading
        title="Job board"
        action={
          <Button
            ref={addButton}
            onPress={() => setAdding(true)}
            onHoverStart={warm}
            onFocus={warm}
            onPressStart={warm}
          >
            <Plus aria-hidden />
            Add job
          </Button>
        }
      />
      {selected && !selectedJob && (
        <div className="flex items-center gap-3">
          <p role="alert">This application is no longer available.</p>
          <Button variant="outline" onPress={closeEditor}>
            Dismiss
          </Button>
        </div>
      )}
      <div className="board-tools">
        <div className="board-label">
          <Columns3 size={18} aria-hidden /> Pipeline
        </div>
        <fieldset className="flex gap-1">
          <legend className="sr-only">Filter stages</legend>
          {["All stages", "Active", "Closed"].map((f) => (
            <Button
              size="sm" variant={filter === f ? "secondary" : "ghost"}
              key={f}
              aria-pressed={filter === f}
              onPress={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </fieldset>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={boardCollisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        autoScroll={{ acceleration: 5, threshold: { x: 0.12, y: 0.12 } }}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Press Enter to open an application. Press Space to pick it up, use the arrow keys to change stages, then press Space to drop or Escape to cancel.",
          },
        }}
        onDragStart={({ active }) => {
          const job = jobs.find((j) => j.id === active.id);
          if (!job) return;
          const dim = active.data.current?.getDragDimensions?.();
          const width = dim?.layoutWidth || 261;
          setDrag({ job, width, scale: (dim?.renderedWidth || width) / width });
        }}
        onDragOver={({ over }) => {
          if (over) setTarget(stageOf(String(over.id)) ?? null);
        }}
        onDragEnd={({ over }) => {
          const status = over && stageOf(String(over.id));
          if (drag && status && drag.job.status !== status)
            void moveTo(drag.job.id, status).catch(() =>
              setNotice("Could not move the application. Try again."),
            );
          endDrag();
        }}
        onDragCancel={endDrag}
      >
        <section
          className="board-scroll"
          aria-label="Application board columns"
        >
          <div className="board-grid">
            {columns.map((stage) => (
              <BoardColumn
                key={stage}
                column={{
                  id: stage,
                  title: stage.charAt(0).toUpperCase() + stage.slice(1),
                  tickets: displayJobs.filter((j) => j.status === stage),
                }}
                onOpen={(id) => {
                  if (drag || performance.now() - lastDragEnd.current < 350)
                    return;
                  openJob(id);
                }}
              />
            ))}
          </div>
        </section>
        {createPortal(
          <DragOverlay
            dropAnimation={
              reduceMotion
                ? null
                : { ...DROP_TRANSITION, sideEffects: DROP_SIDE_EFFECTS }
            }
          >
            {drag && (
              <div
                className="origin-top-left"
                style={{ width: drag.width, transform: `scale(${drag.scale})` }}
              >
                <TicketCard ticket={drag.job} overlay />
              </div>
            )}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <output className="board-foot">{notice}</output>
      {editor && (
        <Suspense fallback={<output>Opening editor…</output>}>
          <Editor
            key={editor === "new" ? "new" : editor.id}
            job={editor === "new" ? undefined : editor}
            close={closeEditor}
            save={async (draft) => {
              await create.mutateAsync(draft);
              if (filter === "Closed") setFilter("All stages");
              setNotice("Job added to Saved.");
            }}
            update={async (id, draft) => {
              await store.update(id, draft);
              await refresh();
              setNotice("Application updated.");
            }}
            remove={async (id) => {
              await store.remove(id);
              await Promise.all([
                refresh(),
                client.invalidateQueries({
                  queryKey: ["directory", store.scope],
                }),
              ]);
              setNotice("Application deleted.");
            }}
            move={moveTo}
          />
        </Suspense>
      )}
    </>
  );
}
