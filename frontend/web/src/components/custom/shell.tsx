import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { buttonVariants } from "../ui/button";
import { ThemeToggle } from "./theme-toggle";
import { TopBarOutlet } from "./page-heading";
import { destinations } from "./navigation";
import { useWorkspace } from "../../lib/workspace";
export function Shell() {
  const [outlet, setOutlet] = useState<HTMLDivElement | null>(null);
  const path = useLocation({ select: (l) => l.pathname });
  const { accountName } = useWorkspace();
  const title =
    destinations.find((d) => d.to === path)?.label ??
    (path === "/" ? "Welcome" : "Account");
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
              variant: path === to ? "secondary" : "ghost",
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
        <TopBarOutlet.Provider value={outlet}>
          <Outlet />
        </TopBarOutlet.Provider>
      </main>
    </>
  );
}
