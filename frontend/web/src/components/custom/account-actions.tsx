import { useState } from "react";
import { useWorkspace } from "../../lib/workspace";
import { PageHeading } from "./page-heading";
import { Button } from "../ui/button";
export function AccountActions() {
  const w = useWorkspace();
  const [error, setError] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-3">
      {w.signIn && (
        <Button variant="outline" onClick={w.signIn}>
          Sign in
        </Button>
      )}
      {w.signOut && (
        <Button
          variant="outline"
          onClick={() => {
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

export function SignInPanel() {
  const { signIn, authMessage } = useWorkspace();
  return (
    <>
      <PageHeading title="Sign in to Mitos" action={<AccountActions />} />
      {!signIn && <p className="panel">{authMessage}</p>}
    </>
  );
}
