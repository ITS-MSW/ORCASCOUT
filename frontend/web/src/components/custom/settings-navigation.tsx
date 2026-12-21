import { useLocation, useNavigate } from "@tanstack/react-router";
import { LiquidSegments } from "../devl/liquid-segments";

const pages = [
  { value: "/profile" as const, href: "/profile", label: "Profile" },
  { value: "/appearance" as const, href: "/appearance", label: "Appearance" },
  { value: "/api-keys" as const, href: "/api-keys", label: "API keys" },
];

export function SettingsNavigation() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  return (
    <nav aria-label="Settings" className="my-3">
      <LiquidSegments
        aria-label="Settings page"
        size="sm"
        options={pages}
        value={pages.find((page) => page.value === pathname)?.value ?? "/profile"}
        onValueChange={async (to) => {
          if (to === pathname) return;
          await navigate({ to });
          // Each settings route mounts its own navigation.
          document
            .querySelector<HTMLElement>(
              'nav[aria-label="Settings"] a[aria-current="page"]',
            )
            ?.focus({ preventScroll: true });
        }}
      />
    </nav>
  );
}
