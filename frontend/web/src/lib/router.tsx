import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "../routeTree.gen";
import { guest } from "../data/jobs";
export const queryClient = new QueryClient();
export const router = createRouter({
  routeTree,
  context: { queryClient, store: guest },
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: ({ reset }) => (
    <section className="panel">
      <h1>Workspace unavailable</h1>
      <p>Check your connection and try again.</p>
      <button
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Retry
      </button>
    </section>
  ),
});
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
