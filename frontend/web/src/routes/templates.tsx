import { createFileRoute } from "@tanstack/react-router";
import { LibraryAccess } from "../components/custom/library-access";
import { canOpenLibrary } from "../data/library-account";
import { TemplateLibrary } from "../components/custom/template-library";
import { templatesOptions } from "../data/templates";

export const Route = createFileRoute("/templates")({
  loader: ({ context }) => {
    if (canOpenLibrary(context.store)) return context.queryClient.prefetchQuery(templatesOptions(context.store));
  },
  component: () => <LibraryAccess><TemplateLibrary /></LibraryAccess>,
});
