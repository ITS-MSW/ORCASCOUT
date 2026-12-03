import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "../components/custom/sections";
import { jobsOptions } from "../data/jobs";
export const Route = createFileRoute("/dashboard")({
  loader: ({ context }) =>
    context.queryClient
      .ensureQueryData(jobsOptions(context.store))
      .then(() => undefined),
  component: Dashboard,
});
