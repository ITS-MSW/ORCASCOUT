import { createRootRouteWithContext, Link } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import type { BoardStore } from "../data/jobs";
import { Shell } from "../components/custom/shell";
export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  store: BoardStore;
}>()({
  component: Shell,
  notFoundComponent: () => (
    <section className="panel">
      <h1>Page not found</h1>
      <Link to="/jobs">Return to jobs</Link>
    </section>
  ),
});
