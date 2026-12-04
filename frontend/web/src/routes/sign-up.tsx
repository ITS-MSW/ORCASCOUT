import { createFileRoute } from "@tanstack/react-router";
import { AuthEntry } from "../components/custom/auth-entry";

export const Route = createFileRoute("/sign-up")({
  validateSearch: (search): { continuation?: boolean } => ({
    continuation: search.continuation === true || undefined,
  }),
  component: Entry,
});

function Entry() {
  const { continuation } = Route.useSearch();
  return <AuthEntry mode="sign-up" continuation={continuation} />;
}
