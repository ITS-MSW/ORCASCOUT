import {
  createRootRouteWithContext,
  Link,
  Outlet,
  redirect,
  useLocation,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import type { BoardStore } from "../data/jobs";
import { Shell } from "../components/custom/shell";
import { ThemeToggle } from "../components/custom/theme-toggle";
import { isAccountPath } from "../lib/auth-entry";
import { useEffect } from "react";

function RootLayout() {
  const path = useLocation({ select: (location) => location.pathname });
  const publicEntry = isAccountPath(path);
  useEffect(() => {
    if (publicEntry)
      document.title =
        (path.startsWith("/sign-up") ? "Create account" : path.startsWith("/sso-callback") ? "Finishing sign-in" : "Sign in") +
        " · Mitos";
  }, [path, publicEntry]);
  if (!publicEntry) return <Shell />;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex justify-end p-3">
        <ThemeToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-12">
        <Outlet />
      </main>
    </div>
  );
}
export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  store: BoardStore;
}>()({
  beforeLoad: ({ context, location }) => {
    if (context.store.scope === "guest" && !isAccountPath(location.pathname)) {
      throw redirect({ to: "/sign-in", replace: true });
    }
  },
  component: RootLayout,
  notFoundComponent: () => (
    <section className="panel">
      <h1>Page not found</h1>
      <Link to="/jobs">Return to jobs</Link>
    </section>
  ),
});
