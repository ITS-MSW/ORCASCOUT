import { lazy, Suspense, useEffect, useState, useRef } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { toast } from "sonner";
import {
  useQuery,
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
import { companyWebsites, jobLogoWebsite, needsDirectoryLogo, logoDirectoryOptions } from "../../data/directory";
import { Button } from "../ui/button";
import type { JobFeedback } from "../devl/jobs-pipeline";
import { LiquidSegments } from "../devl/liquid-segments";
import { KanbanBoard } from "../devl/kanban-board";
import { loadDetails, loadEditor, warmDetails, warmEditor as warm } from "./editor-loader";
import { PageHeading } from "./page-heading";
import { LogoLoader } from "../animations/logo-loader";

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
const Details = lazy(loadDetails);

export function JobsBoard() {
  const { store } = useWorkspace();
  return <Board key={store.scope} store={store} />;
}
function Board({ store }: { store: BoardStore }) {
  const { data: jobs } = useSuspenseQuery(jobsOptions(store));
  const { data: websites } = useQuery({
    ...logoDirectoryOptions(store),
    enabled: jobs.some(needsDirectoryLogo),
    select: companyWebsites,
  });
  const client = useQueryClient();
  const [filter, setFilter] = useState("All stages");
  const { selected, create: adding } = jobsRoute.useSearch();
  const navigate = jobsRoute.useNavigate();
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
  // The details panel opens from any card, so fetch it once the board is up.
  useEffect(warmDetails, []);
  const [feedback, setFeedback] = useState<JobFeedback | null>(null);
  const sequence = useRef(0);
  function markChanged(id: string, offer = false) {
    setFeedback({ id, offer, sequence: ++sequence.current });
  }
  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 1600);
    return () => window.clearTimeout(timeout);
  }, [feedback]);
  const moveTo = async (id: string, status: string) => {
    await move.mutateAsync({ id, status });
    markChanged(id, status === "offer");
    toast.success("Application moved to " + stageName(status) + ".");
  };
  const pendingMove = move.isPending ? move.variables : undefined;
  const cards = jobs.map((job) => ({
    ...job,
    companyWebsite: jobLogoWebsite(job, websites),
  }));
  const boardJobs = pendingMove
    ? cards.map((job) =>
        job.id === pendingMove.id
          ? { ...job, status: pendingMove.status }
          : job,
      )
    : cards;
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
    await navigate({ search: {}, replace: true });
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
            onClick={() => void navigate({ search: { create: true } })}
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
        <LiquidSegments<View>
          aria-label="Jobs view"
          size="sm"
          value={view}
          onValueChange={setView}
          options={[
            { value: "board", label: "Board", icon: <Columns3 aria-hidden /> },
            { value: "list", label: "List", icon: <List aria-hidden /> },
          ]}
        />
        <LiquidSegments
          aria-label="Filter stages"
          size="sm"
          value={filter}
          onValueChange={setFilter}
          options={["All stages", "Active", "Closed"].map((value) => ({
            value,
            label: value,
          }))}
        />
      </div>

      {view === "list" ? (
        <Suspense fallback={<LogoLoader label="Loading applications" />}>
          <JobList
            feedback={feedback}
            jobs={cards}
            columns={columns}
            onOpen={openJob}
          />
        </Suspense>
      ) : (
        <KanbanBoard
          feedback={feedback}
          jobs={boardJobs}
          columns={columns}
          busy={move.isPending}
          onOpen={openJob}
          onMove={moveCard}
        />
      )}
      {editor === "new" && (
        <Suspense fallback={<LogoLoader label="Opening the form" />}>
          <Editor
            close={closeEditor}
            save={async (draft) => {
              await create.mutateAsync(draft);
              if (filter === "Closed") setFilter("All stages");
              toast.success("Job added to Saved.");
            }}
          />
        </Suspense>
      )}
      {editor && editor !== "new" && (
        <Suspense fallback={<LogoLoader label="Opening application" />}>
          <Details
            key={editor.id}
            job={editor}
            close={closeEditor}
            update={async (id, draft) => {
              await store.update(id, draft);
              await refresh();
              markChanged(id);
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
