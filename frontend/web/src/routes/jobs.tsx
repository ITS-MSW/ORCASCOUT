import { createFileRoute } from "@tanstack/react-router";
import { jobsOptions } from "../data/jobs";
import { JobsBoard } from "../components/custom/jobs-board";
export const Route = createFileRoute("/jobs")({
  validateSearch: (search): { selected?: string; create?: true } => {
    if (search.create === true) return { create: true };
    return typeof search.selected === "string" && search.selected
      ? { selected: search.selected }
      : {};
  },
  loader: ({ context }) =>
    context.queryClient
      .fetchQuery(jobsOptions(context.store))
      .then(() => undefined),
  component: JobsBoard,
});
