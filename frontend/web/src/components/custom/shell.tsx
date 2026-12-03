import { useEffect } from "react";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "../ui/button";
import { ThemeToggle } from "./theme-toggle";
import { useTopBar } from "./page-heading";
import {
  destinations,
  profileDestination,
  workspaceDestinations,
} from "./navigation";
import { useWorkspace } from "../../lib/workspace";
import { WorkspaceLauncher } from "./workspace-launcher";
export function Shell() {
  const setOutlet = useTopBar((state) => state.setOutlet);
  const path = useLocation({ select: (l) => l.pathname });
  const { accountName, store } = useWorkspace();
  const activePage = path === "/appearance" ? "/profile" : path;
  const title =
    destinations.find((d) => d.to === path)?.label ??
    (path === "/appearance"
      ? "Appearance"
      : path === "/"
        ? "Welcome"
        : "Account");
  useEffect(() => {
    document.title = title + " · OrcaScout";
  }, [title]);
  return (
    <>
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <header className="appbar">
        <Link to="/" className="wordmark" aria-label="OrcaScout home">
          <img src="/orca-mark.png" alt="" width="38" height="38" />
          <span>OrcaScout</span>
        </Link>
        <div ref={setOutlet} className="topbar-actions" />
        <ThemeToggle />
        <Link
          to={profileDestination.to}
          title={profileDestination.label}
          aria-label={
            accountName ? `Profile · ${accountName}` : profileDestination.label
          }
          aria-current={path === "/appearance" ? "location" : undefined}
          activeProps={{ "aria-current": "page" }}
          className={buttonVariants({
            variant:
              activePage === profileDestination.to ? "secondary" : "ghost",
            size: "icon",
          })}
        >
          <profileDestination.icon size={16} aria-hidden />
        </Link>
      </header>
      <nav className="rail" aria-label="Workspace navigation">
        <WorkspaceLauncher key={store.scope} />
        {workspaceDestinations.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            aria-label={label}
            title={label}
            className={buttonVariants({
              variant: activePage === to ? "secondary" : "ghost",
              size: "icon",
            })}
            data-destination={to}
            activeProps={{ "aria-current": "page" }}
          >
            <Icon size={16} aria-hidden />
          </Link>
        ))}
      </nav>
      <main
        id="workspace"
        tabIndex={-1}
        className={path === "/jobs" ? "workspace workspace-board" : "workspace"}
      >
        <Outlet />
      </main>
    </>
  );
}
