import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { queryClient, router } from "./lib/router";
import { WorkspaceContext, type Workspace } from "./lib/workspace";
import { guest, jobsOptions, local } from "./data/jobs";

export function App({ account }: { account?: Partial<Workspace> }) {
  const [localMode, setLocalMode] = useState(() => {
    try {
      return sessionStorage.getItem("orcascout.demo") === "1";
    } catch {
      return false;
    }
  });
  function setLocal(enabled: boolean) {
    setLocalMode(enabled);
    try {
      sessionStorage.setItem("orcascout.demo", enabled ? "1" : "0");
    } catch {
      /* Memory-only mode. */
    }
  }
  const store = account?.store ?? (localMode ? local : guest);
  useEffect(() => {
    void router.invalidate();
    const refresh = () => {
      if (store === local)
        void queryClient.invalidateQueries({
          queryKey: jobsOptions(local).queryKey,
        });
    };
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      if (store.scope.startsWith("account:"))
        queryClient.removeQueries({ queryKey: jobsOptions(store).queryKey });
    };
  }, [store]);
  return (
    <WorkspaceContext.Provider
      value={{
        authMessage: window.isSecureContext
          ? "Account sign-in is unavailable here."
          : "Open on localhost or HTTPS to sign in.",
        ...account,
        store,
        setLocal,
      }}
    >
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} context={{ queryClient, store }} />
      </QueryClientProvider>
    </WorkspaceContext.Provider>
  );
}
