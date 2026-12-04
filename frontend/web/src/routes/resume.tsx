import { createFileRoute } from "@tanstack/react-router";
import { LibraryAccess } from "../components/custom/library-access";
import { canOpenLibrary } from "../data/library-account";
import { CvLibrary } from "../components/custom/cv-library";
import { cvsOptions } from "../data/cvs";

export const Route = createFileRoute("/resume")({
  loader: ({ context }) => {
    if (canOpenLibrary(context.store)) return context.queryClient.prefetchQuery(cvsOptions(context.store));
  },
  component: () => <LibraryAccess><CvLibrary /></LibraryAccess>,
});
