import { createFileRoute } from "@tanstack/react-router";
import { DeferredSection } from "../components/custom/sections";
export const Route = createFileRoute("/emails")({
  component: () => (
    <DeferredSection
      title="Email DB"
      description="Recruiter and company contacts will appear here when the address book is connected."
    />
  ),
});
