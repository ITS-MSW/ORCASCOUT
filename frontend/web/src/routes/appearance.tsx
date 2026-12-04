import { createFileRoute } from "@tanstack/react-router";
import { AppearanceSettings } from "../components/devl/appearance-settings";
import { PageHeading } from "../components/custom/page-heading";
import { SettingsNavigation } from "../components/custom/settings-navigation";

export const Route = createFileRoute("/appearance")({
  component: () => (
    <>
      <PageHeading title="Appearance" />
      <SettingsNavigation />
      <AppearanceSettings />
    </>
  ),
});
