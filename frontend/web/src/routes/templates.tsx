import { createFileRoute } from "@tanstack/react-router";
import { DeferredSection } from "../components/custom/sections";
export const Route = createFileRoute("/templates")({
  component: () => (
    <DeferredSection
      title="Templates"
      description="Saved email templates will appear here when the template library is connected."
    />
  ),
});
