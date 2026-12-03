import { useEffect } from "react";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "../ui/button";
import { ThemeToggle } from "./theme-toggle";
import { useTopBar } from "./page-heading";
import { destinations } from "./navigation";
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
        <WorkspaceLauncher key={store.scope} />
        <div ref={setOutlet} className="topbar-actions" />
        <ThemeToggle />
      </header>
      <nav className="rail" aria-label="Workspace navigation">
        {destinations.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            aria-label={
              to === "/profile" && accountName
                ? "Account: " + accountName
                : label
            }
            title={label}
            className={buttonVariants({
              variant: activePage === to ? "secondary" : "ghost",
              size: "icon",
            })}
            data-destination={to}
            aria-current={
              activePage === to && path !== to ? "location" : undefined
            }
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
