import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SignInPanel } from "../components/custom/account-actions";
import { useWorkspace } from "../lib/workspace";
export const Route = createFileRoute("/sign-in")({ component: SignIn });
function SignIn() {
  const { store } = useWorkspace();
  return store.client ? <Navigate to="/jobs" replace /> : <SignInPanel />;
}
