import { createFileRoute } from "@tanstack/react-router";
import { jobsOptions } from "../data/jobs";
import { JobsBoard } from "../components/custom/jobs-board";
export const Route = createFileRoute("/jobs")({
  loader: ({ context }) =>
    context.queryClient
      .ensureQueryData(jobsOptions(context.store))
      .then(() => undefined),
  component: JobsBoard,
});
