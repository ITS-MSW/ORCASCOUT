import { createFileRoute } from "@tanstack/react-router";
import { DirectoryPage } from "../components/custom/directory-page";
import { directoryOptions } from "../data/directory";
import { jobsOptions } from "../data/jobs";

export const Route = createFileRoute("/emails")({
  loader: async ({ context: { queryClient, store } }) => {
    if (store.scope === "guest") return;
    await Promise.all([
      queryClient.ensureQueryData(directoryOptions(store)),
      queryClient.ensureQueryData(jobsOptions(store)),
    ]);
  },
  component: DirectoryPage,
});
