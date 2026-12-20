import { createFileRoute } from "@tanstack/react-router";
import { ApiKeyManager } from "../components/custom/api-key-manager";
import { LibraryAccess } from "../components/custom/library-access";
import { apiKeysOptions } from "../data/api-keys";
import { canOpenLibrary } from "../data/library-account";

export const Route = createFileRoute("/api-keys")({
  loader: ({ context }) => {
    if (canOpenLibrary(context.store)) return context.queryClient.prefetchQuery(apiKeysOptions(context.store));
  },
  component: () => <LibraryAccess><ApiKeyManager /></LibraryAccess>,
});
