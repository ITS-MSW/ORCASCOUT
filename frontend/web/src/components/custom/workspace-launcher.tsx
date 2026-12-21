import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import {
  Briefcase,
  Laptop,
  Moon,
  Palette,
  Plus,
  Search,
  Sun,
} from "@keyline-icons/react/duotone";
import { jobsOptions, stageName } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Launcher, type LauncherAction } from "../devl/launcher";
import { destinations } from "./navigation";
import { LogoLoader } from "../animations/logo-loader";

export function WorkspaceLauncher() {
  const { store } = useWorkspace();
  const navigate = useNavigate();
  const { setTheme, resolvedTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const jobs = useQuery({
    ...jobsOptions(store),
    enabled: open && store.scope !== "guest",
  });
  const actions: LauncherAction[] = [
    ...(store.scope === "guest"
      ? []
      : [
          {
            id: "new-job",
            label: "Add job",
            group: "Actions",
            icon: <Plus />,
            keywords: ["new application", "create"],
            done: "Opened job editor",
            onSelect: () => {
              void navigate({ to: "/jobs", search: { create: true } });
            },
          },
          {
            id: "find-job",
            label: "Find an application…",
            group: "Actions",
            icon: <Search />,
            page: "jobs",
          },
        ]),
    ...destinations.map(({ to, label, icon: Icon }) => ({
      id: to,
      label,
      keywords: to === "/resume" ? ["cv", "cvs"] : undefined,
      group: "Navigation",
      icon: <Icon />,
      done: "Opened " + label,
      onSelect: () => {
        void navigate({ to });
      },
    })),
    {
      id: "/appearance",
      label: "Appearance",
      group: "Navigation",
      icon: <Palette />,
      onSelect: () => {
        void navigate({ to: "/appearance" });
      },
    },
    {
      id: "toggle-theme",
      label: "Toggle light / dark mode",
      group: "Settings",
      icon: <Moon />,
      shortcut: ["D"],
      done: "Switched appearance",
      onSelect: () => setTheme(resolvedTheme === "dark" ? "light" : "dark"),
    },
    {
      id: "theme",
      label: "Change theme…",
      group: "Settings",
      icon: <Sun />,
      page: "theme",
    },
  ];
  const themes = [
    { id: "light", label: "Light", icon: <Sun /> },
    { id: "dark", label: "Dark", icon: <Moon /> },
    { id: "system", label: "System", icon: <Laptop /> },
  ];
  return (
    <Launcher
      actions={actions}
      onOpenChange={setOpen}
      pages={{
        theme: {
          title: "Theme",
          placeholder: "Choose a theme…",
          actions: themes.map(({ id, label, icon }) => ({
            id: "theme-" + id,
            label,
            icon,
            done: "Theme set to " + label,
            onSelect: () => setTheme(id),
          })),
        },
        jobs: {
          title: "Applications",
          placeholder: "Search by role, company or stage…",
          emptyMessage: jobs.isError
            ? "Could not load applications."
            : jobs.isPending
              ? <LogoLoader placement="inline" label="Loading applications" />
              : "No applications yet.",
          actions: (jobs.data ?? []).map((job) => ({
            id: "job-" + job.id,
            label: job.title + " · " + job.companyName,
            icon: <Briefcase />,
            keywords: [stageName(job.status), job.location ?? ""],
            done: "Opened application",
            onSelect: () => {
              void navigate({ to: "/jobs", search: { selected: job.id } });
            },
          })),
        },
      }}
    />
  );
}
