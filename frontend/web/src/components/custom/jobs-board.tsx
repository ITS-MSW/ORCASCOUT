import { lazy, Suspense, useState, useRef } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import {
  useSuspenseQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Plus, Columns3, List } from "@keyline-icons/react/duotone";
import {
  jobsOptions,
  stages,
  stageName,
  type NewJob,
  type BoardStore,
} from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import { KanbanBoard } from "../devl/kanban-board";
import { loadEditor, warmEditor as warm } from "./editor-loader";
import { PageHeading } from "./page-heading";

const JobList = lazy(() =>
  import("../devl/issue-tracker").then((module) => ({
    default: module.IssueTracker,
  })),
);

type View = "board" | "list";
const useJobsView = create<{ view: View; setView: (view: View) => void }>()(
  persist(
    (set) => ({
      view: "board",
      setView: (view) => set({ view }),
    }),
    { name: "orcascout.jobs-view", partialize: ({ view }) => ({ view }) },
  ),
);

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
  const { view, setView } = useJobsView();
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
    toast.success("Application moved to " + stageName(status) + ".");
  };
  const pendingMove = move.isPending ? move.variables : undefined;
  const boardJobs = pendingMove
    ? jobs.map((job) =>
        job.id === pendingMove.id
          ? { ...job, status: pendingMove.status }
          : job,
      )
    : jobs;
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
      // A deep link or deleted card may have no opener. Only supply a fallback
      // if focus is still unclaimed, especially when another dialog just opened.
      if (
        document.activeElement !== document.body ||
        document.querySelector('[role="dialog"]')
      )
        return;
      const card =
        id &&
        document.querySelector<HTMLButtonElement>(
          `button[data-job-id="${CSS.escape(id)}"]:not([inert] *)`,
        );
      (card || addButton.current)?.focus();
    });
  }
  async function moveCard(id: string, status: string) {
    try {
      await moveTo(id, status);
    } catch {
      toast.error("Could not move the application. Try again.");
    }
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLButtonElement>(
          `button[data-job-id="${CSS.escape(id)}"]`,
        )
        ?.focus();
    });
  }

  return (
    <>
      <PageHeading
        title="Jobs"
        action={
          <Button
            ref={addButton}
            onClick={() => setAdding(true)}
            onPointerEnter={warm}
            onFocus={warm}
            onPointerDown={warm}
          >
            <Plus aria-hidden />
            Add job
          </Button>
        }
      />
      {selected && !selectedJob && (
        <div className="flex items-center gap-3">
          <p role="alert">This application is no longer available.</p>
          <Button variant="outline" onClick={closeEditor}>
            Dismiss
          </Button>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <fieldset className="flex gap-1">
          <legend className="sr-only">Jobs view</legend>
          {(["board", "list"] as const).map((mode) => {
            const Icon = mode === "board" ? Columns3 : List;
            return (
              <Button
                size="sm"
                key={mode}
                variant={view === mode ? "secondary" : "ghost"}
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
              >
                <Icon aria-hidden />
                {mode === "board" ? "Board" : "List"}
              </Button>
            );
          })}
        </fieldset>
        <fieldset className="flex gap-1">
          <legend className="sr-only">Filter stages</legend>
          {["All stages", "Active", "Closed"].map((f) => (
            <Button
              size="sm"
              variant={filter === f ? "secondary" : "ghost"}
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </fieldset>
      </div>

      {view === "list" ? (
        <Suspense fallback={<output>Loading applications…</output>}>
          <JobList jobs={jobs} columns={columns} onOpen={openJob} />
        </Suspense>
      ) : (
        <KanbanBoard
          jobs={boardJobs}
          columns={columns}
          busy={move.isPending}
          onOpen={openJob}
          onMove={moveCard}
        />
      )}
      {editor && (
        <Suspense fallback={<output>Opening editor…</output>}>
          <Editor
            key={editor === "new" ? "new" : editor.id}
            job={editor === "new" ? undefined : editor}
            close={closeEditor}
            save={async (draft) => {
              await create.mutateAsync(draft);
              if (filter === "Closed") setFilter("All stages");
              toast.success("Job added to Saved.");
            }}
            update={async (id, draft) => {
              await store.update(id, draft);
              await refresh();
              toast.success("Application updated.");
            }}
            remove={async (id) => {
              await store.remove(id);
              await Promise.all([
                refresh(),
                client.invalidateQueries({
                  queryKey: ["directory", store.scope],
                }),
              ]);
              toast.success("Application deleted.");
            }}
            move={moveTo}
          />
        </Suspense>
      )}
    </>
  );
}
