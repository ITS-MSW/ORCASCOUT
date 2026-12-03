import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { queryClient, router } from "./lib/router";
import { WorkspaceContext, type Workspace } from "./lib/workspace";
import { guest, local } from "./data/jobs";
import { ThemeToggle } from "./components/custom/theme-toggle";
import { SignInPanel } from "./components/custom/account-actions";

export function App({ account }: { account?: Partial<Workspace> }) {
  const store = account?.store ?? (import.meta.env.DEV ? local : guest);
  useEffect(() => {
    if (store === guest) return;
    void router.invalidate();
    const refresh = () => {
      void queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[1] === store.scope,
      });
    };
    if (store === local) window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      if (store.scope.startsWith("account:")) {
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[1] === store.scope,
        });
      }
    };
  }, [store]);
  return (
    <WorkspaceContext.Provider
      value={{ authMessage: "Sign-in is unavailable.", ...account, store }}
    >
      <QueryClientProvider client={queryClient}>
        {store === guest ? (
          <>
            <header className="appbar justify-end">
              <ThemeToggle />
            </header>
            <main className="workspace">
              <SignInPanel />
            </main>
          </>
        ) : (
          <RouterProvider
            key={store.scope}
            router={router}
            context={{ queryClient, store }}
          />
        )}
      </QueryClientProvider>
    </WorkspaceContext.Provider>
  );
}
