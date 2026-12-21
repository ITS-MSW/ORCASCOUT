import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "../routeTree.gen";
import { Button } from "../components/ui/button";
import { guest } from "../data/jobs";
import { LogoLoader } from "../components/animations/logo-loader";
export const queryClient = new QueryClient();
export const router = createRouter({
  routeTree,
  context: { queryClient, store: guest },
  defaultPreload: "intent",
  defaultPreloadDelay: 50,
  defaultPendingComponent: () => <LogoLoader />,
  defaultPreloadStaleTime: 0,
  defaultErrorComponent: ({ reset }) => (
    <section className="panel">
      <h1>Workspace unavailable</h1>
      <p>Check your connection and try again.</p>
      <Button variant="outline"
        onClick={() => {
          reset();
          void router.invalidate();
        }}
      >
        Retry
      </Button>
    </section>
  ),
});
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
