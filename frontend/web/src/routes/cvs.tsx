import { createFileRoute } from "@tanstack/react-router";
import { DeferredSection } from "../components/custom/sections";
export const Route = createFileRoute("/cvs")({
  component: () => (
    <DeferredSection
      title="CVs"
      description="CV versions will appear here when document management is connected."
    />
  ),
});
