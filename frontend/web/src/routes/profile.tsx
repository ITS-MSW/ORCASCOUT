import { createFileRoute } from "@tanstack/react-router";
import { LibraryAccess } from "../components/custom/library-access";
import { canOpenLibrary } from "../data/library-account";
import { ProfileEditor } from "../components/custom/profile-editor";
import { profileOptions } from "../data/profile";

export const Route = createFileRoute("/profile")({
  loader: ({ context }) => {
    if (canOpenLibrary(context.store)) return context.queryClient.prefetchQuery(profileOptions(context.store));
  },
  component: () => <LibraryAccess><ProfileEditor /></LibraryAccess>,
});
