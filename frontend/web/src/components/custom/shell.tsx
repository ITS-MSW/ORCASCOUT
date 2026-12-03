import { useEffect } from "react";
import { Link, Outlet, useLocation } from "@tanstack/react-router";
import { User } from "@keyline-icons/react/fill";
import { destinations } from "./navigation";
import { useWorkspace } from "../../lib/workspace";
export function Shell() {
  const path = useLocation({ select: (l) => l.pathname });
  const { store, accountName } = useWorkspace();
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
          OrcaScout
        </Link>
        <span className="workspace-mode">
          <i aria-hidden />
          {store.scope === "local"
            ? "Local demo"
            : store.scope === "guest"
              ? "Workspace preview"
              : "Personal workspace"}
        </span>
      </header>
      <nav className="rail" aria-label="Workspace navigation">
        {destinations
          .filter((d) => d.to !== "/profile")
          .map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              aria-label={label}
              title={label}
              className="rail-link"
              activeProps={{ "aria-current": "page" }}
            >
              <Icon size={22} aria-hidden />
              <span>{label}</span>
            </Link>
          ))}
      </nav>
      <Link
        to="/profile"
        title="Profile"
        aria-label={accountName ? "Account: " + accountName : "Profile"}
        className="account-link"
        activeProps={{ "aria-current": "page" }}
      >
        <User size={22} aria-hidden />
      </Link>
      <main id="workspace" tabIndex={-1} className="workspace">
        <Outlet />
      </main>
    </>
  );
}
