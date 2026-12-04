import { Navigate } from "@tanstack/react-router";
import { useWorkspace } from "../../lib/workspace";
import type { EntryProps } from "../../lib/auth-entry";
import { SignInCard } from "../devl/sign-in-card";

export function AuthEntry({ mode, continuation }: EntryProps) {
  const { store, authEntry: ConnectedEntry, authMessage } = useWorkspace();
  if (mode !== "sso-callback" && store.client)
    return <Navigate to="/jobs" replace />;
  if (ConnectedEntry)
    return <ConnectedEntry mode={mode} continuation={continuation} />;
  if (mode === "sso-callback")
    return (
      <div className="grid justify-items-center gap-3">
        <p role="alert">{authMessage}</p>
        <a className="underline" href="/sign-in">
          Return to sign in
        </a>
      </div>
    );
  return <SignInCard key={mode} mode={mode} unavailable={authMessage} />;
}
