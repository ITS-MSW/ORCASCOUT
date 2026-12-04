import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/cvs")({
  beforeLoad: ({ location }) => {
    throw redirect({
      to: "/resume",
      search: location.search,
      hash: location.hash,
      replace: true,
    });
  },
});
