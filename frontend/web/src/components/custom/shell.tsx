import { type CSSProperties, useEffect } from "react";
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
import { cn } from "../../lib/utils";
import { WorkspaceLauncher } from "./workspace-launcher";
import { DockTooltip } from "./dock-tooltip";
import { TooltipProvider } from "../ui/tooltip";

export function Shell() {
  const setOutlet = useTopBar((state) => state.setOutlet);
  const setHeadingOutlet = useTopBar((state) => state.setHeadingOutlet);
  const path = useLocation({ select: (l) => l.pathname });
  const { accountName, store } = useWorkspace();
  const activePage = path === "/appearance" ? "/profile" : path;
  const dockIndex = workspaceDestinations.findIndex(({ to }) => to === activePage);
  const title =
    destinations.find((d) => d.to === path)?.label ??
    (path === "/appearance"
      ? "Appearance"
      : path === "/"
        ? "Welcome"
        : "Account");
  useEffect(() => {
    document.title = title + " · Mitos";
  }, [title]);
  return (
    <>
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <header className="appbar">
        <Link to="/" className="wordmark" aria-label="Mitos home">
          <img
            src="/brand/mitos-c-64.png"
            srcSet="/brand/mitos-c-64.png 1.5x, /brand/mitos-c-mark.png 3x"
            alt=""
            width="38"
            height="38"
          />
          <span>Mitos</span>
        </Link>
        <div ref={setHeadingOutlet} className="topbar-heading" />
        <div className="topbar-tools">
          <div ref={setOutlet} className="topbar-actions" />
          <div className="topbar-account">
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
          </div>
        </div>
      </header>
      <TooltipProvider>
        <nav className="rail" aria-label="Workspace navigation">
          <WorkspaceLauncher key={store.scope} />
          <div className="dock-track">
            {dockIndex >= 0 && (
              <span
                aria-hidden
                className="dock-pill"
                style={{ "--dock-index": dockIndex } as CSSProperties}
              />
            )}
            {workspaceDestinations.map(({ to, label, icon: Icon }) => (
              <DockTooltip key={to} label={label}>
                <Link
                  to={to}
                  aria-label={label}
                  className={cn(
                    "relative grid size-(--dock-size) shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
                    activePage === to
                      ? "text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                  data-destination={to}
                  activeOptions={{ exact: true, includeSearch: false }}
                  activeProps={{ "aria-current": "page" }}
                >
                  <Icon size={16} aria-hidden />
                </Link>
              </DockTooltip>
            ))}
          </div>
        </nav>
      </TooltipProvider>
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
