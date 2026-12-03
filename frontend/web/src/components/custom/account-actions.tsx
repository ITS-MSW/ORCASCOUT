import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRight } from "@keyline-icons/react/duotone";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
export function AccountActions() {
  const w = useWorkspace();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-3">
      {w.store.scope === "guest" && (
        <Button
          onPress={() => {
            w.setLocal(true);
            void navigate({ to: "/jobs" });
          }}
        >
          Try local board <ArrowUpRight aria-hidden />
        </Button>
      )}
      {w.store.scope === "local" && (
        <Button variant="outline" onPress={() => w.setLocal(false)}>
          Leave local demo
        </Button>
      )}
      {w.signIn && (
        <Button variant="outline" onPress={w.signIn}>
          Sign in
        </Button>
      )}
      {w.signOut && (
        <Button
          variant="outline"
          onPress={() => {
            void w
              .signOut?.()
              .catch(() => setError("Sign-out failed. Try again."));
          }}
        >
          Sign out
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
