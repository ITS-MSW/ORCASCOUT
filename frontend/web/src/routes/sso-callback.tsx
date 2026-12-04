import { createFileRoute } from "@tanstack/react-router";
import { AuthEntry } from "../components/custom/auth-entry";

export const Route = createFileRoute("/sso-callback")({
  component: () => <AuthEntry mode="sso-callback" />,
});
