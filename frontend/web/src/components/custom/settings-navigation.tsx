import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function SettingsNavigation() {
  const base =
    "rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground";
  const active = {
    className: cn(base, "bg-secondary font-medium text-secondary-foreground"),
  };
  return (
    <nav aria-label="Settings" className="my-3 flex gap-1">
      <Link className={base} activeProps={active} to="/profile">
        Profile
      </Link>
      <Link className={base} activeProps={active} to="/appearance">
        Appearance
      </Link>
    </nav>
  );
}
