import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Drawer } from "@base-ui/react/drawer";
import { toast } from "sonner";
import { MoreHorizontal, X } from "@keyline-icons/react/duotone";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";

// The details panel shared by jobs, Email DB entries, resumes and templates:
// a side panel on wide screens and a swipeable bottom sheet on phones.

const phoneQuery = "(max-width: 640px)";
function subscribePhone(onChange: () => void) {
  const query = matchMedia(phoneQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
export const usePhone = () =>
  useSyncExternalStore(subscribePhone, () => matchMedia(phoneQuery).matches);

export const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
export function ago(time: number, now: number) {
  // A change saved after the panel opened is still "just now", never in the future.
  const minutes = Math.round(Math.min(0, time - now) / 60_000);
  if (minutes === 0) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return relative.format(days, "day");
  const months = Math.round(days / 30);
  if (Math.abs(months) < 12) return relative.format(months, "month");
  return relative.format(Math.round(days / 365), "year");
}

export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Could not copy. Select the text to copy it.");
  }
}

export function SidePanel({
  label,
  icon,
  labelledBy,
  actions,
  busy = false,
  close,
  children,
}: {
  /** What the panel shows right now, for example Application or Edit template. */
  label: string;
  icon: ReactNode;
  /** The id of the element that names the panel. Defaults to the bar label. */
  labelledBy?: string;
  actions?: ReactNode;
  busy?: boolean;
  close: () => void;
  /** A SidePanelBody, optionally followed by a SidePanelFooter. */
  children: ReactNode;
}) {
  const phone = usePhone();
  const labelId = useId();
  return (
    <Drawer.Root
      open
      swipeDirection={phone ? "down" : "right"}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="job-panel-backdrop" />
        <Drawer.Viewport className="job-panel-viewport">
          <Drawer.Popup className="job-panel" aria-labelledby={labelledBy ?? labelId}>
            {phone && <span aria-hidden className="job-panel-handle" />}
            <header className="job-panel-bar">
              <span className="job-panel-bar-title">
                {icon}
                <span id={labelledBy ? undefined : labelId}>{label}</span>
              </span>
              {actions}
              <Drawer.Close
                aria-label="Close"
                disabled={busy}
                render={<Button variant="ghost" size="icon-sm" />}
              >
                <X aria-hidden />
              </Drawer.Close>
            </header>
            {children}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** The scrolling part of the panel. Each view mounts its own body, so it starts at the top. */
export function SidePanelBody({
  focus,
  children,
}: {
  /** Move focus on open: the first field of a form, or the safe button of a confirmation. */
  focus?: "field" | "safe";
  children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    const target =
      focus === "field"
        ? body.current?.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), textarea")
        : body.current?.closest(".job-panel")?.querySelector<HTMLElement>("[data-safe-action]");
    target?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <div ref={body} className="job-panel-body">
      {children}
    </div>
  );
}

export function SidePanelFooter({ children }: { children: ReactNode }) {
  return <footer className="job-panel-footer">{children}</footer>;
}

export function PanelTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <Drawer.Title id={id} className="job-panel-title">
      {children}
    </Drawer.Title>
  );
}

export function PanelDescription({ children }: { children: ReactNode }) {
  return (
    <Drawer.Description className="text-sm text-muted-foreground wrap-anywhere">
      {children}
    </Drawer.Description>
  );
}

export function PanelSection({
  title,
  action,
  label,
  children,
}: {
  title: string;
  action?: ReactNode;
  /** An accessible name when the section has no visible heading. */
  label?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="job-section" aria-labelledby={label ? undefined : id} aria-label={label}>
      <div className="job-section-heading">
        <h3 id={id}>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export type Fact = { icon: ReactNode; label: string; value: ReactNode };
export function Facts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="job-facts">
      {facts.map(({ icon, label, value }) => (
        <div key={label} className="job-fact">
          <dt>
            {icon}
            {label}
          </dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export type MenuItem = {
  label: string;
  icon: ReactNode;
  run: () => void;
  destructive?: boolean;
};
/** The "…" menu in the panel bar: copy actions first, Delete last. */
export function MoreMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button variant="ghost" size="icon-sm" />}
        aria-label="More actions"
        title="More actions"
      >
        <MoreHorizontal aria-hidden />
      </PopoverTrigger>
      <PopoverPopup align="end">
        <div className="grid min-w-44 gap-0.5">
          {items.map((item) => (
            <Button
              key={item.label}
              variant={item.destructive ? "destructive-outline" : "ghost"}
              size="sm"
              onClick={() => {
                setOpen(false);
                item.run();
              }}
            >
              {item.icon}
              {item.label}
            </Button>
          ))}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
