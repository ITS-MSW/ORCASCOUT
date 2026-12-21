import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { Drawer } from "@base-ui/react/drawer";
import { Select as SelectParts } from "@base-ui/react/select";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Briefcase,
  Buildings,
  Calendar,
  ChevronsUpDown,
  Clock,
  Copy,
  Globe,
  History,
  Laptop,
  Link,
  MapPin,
  MoneyBag,
  MoreHorizontal,
  Pen,
  Signpost,
  StickyNote,
  StickyNotePlus,
  Bin,
  X,
} from "@keyline-icons/react/duotone";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Button, buttonVariants } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SelectItem, SelectPopup } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { stageAppearance } from "../devl/jobs-pipeline";
import { stages, stageName, type Job, type NewJob } from "../../data/jobs";
import { CompanyAvatar } from "./company-avatar";
import { JobConnection } from "./job-connection";
import { JobForm, arrangements } from "./job-form";

type View = "details" | "edit" | "delete";
type BadgeVariant = "secondary" | "info" | "warning" | "success" | "error" | "outline";

const stageBadge: Record<string, BadgeVariant> = {
  saved: "secondary",
  applied: "info",
  interview: "warning",
  offer: "success",
  rejected: "error",
};
const progressStages = ["saved", "applied", "interview", "offer"] as const;
const closedStages = new Set(["rejected", "ghosted", "archived"]);

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
function ago(time: number, now: number) {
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
function listingUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

const phoneQuery = "(max-width: 640px)";
function subscribePhone(onChange: () => void) {
  const query = matchMedia(phoneQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const usePhone = () =>
  useSyncExternalStore(subscribePhone, () => matchMedia(phoneQuery).matches);

function draftOf(job: Job): NewJob {
  return {
    title: job.title,
    companyName: job.companyName,
    companyWebsite: job.companyWebsite ?? "",
    location: job.location ?? "",
    url: job.url ?? "",
    remoteType: job.remoteType ?? "",
    salary: job.salary ?? "",
    notes: job.notes ?? "",
  };
}

export default function JobDetails({
  job,
  close,
  move,
  update,
  remove,
}: {
  job: Job;
  close: () => void;
  move: (id: string, status: string) => Promise<void>;
  update: (id: string, draft: NewJob) => Promise<void>;
  remove: (id: string) => Promise<void>;
}) {
  const phone = usePhone();
  const [view, setView] = useState<View>("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
  const body = useRef<HTMLDivElement>(null);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
    } catch {
      setError("Could not save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function show(next: View) {
    setError("");
    setView(next);
  }
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
    const target =
      view === "edit"
        ? body.current?.querySelector<HTMLElement>('input[name="title"]')
        : view === "delete"
          ? body.current?.querySelector<HTMLElement>("[data-safe-action]")
          : null;
    target?.focus({ preventScroll: true });
  }, [view]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const val = (key: string) => String(data.get(key) ?? "").trim();
    const draft = {
      title: val("title"),
      companyName: val("companyName"),
      companyWebsite: val("companyWebsite"),
      location: val("location"),
      url: val("url"),
      remoteType: val("remoteType"),
      salary: val("salary"),
      notes: val("notes"),
    };
    if (!draft.title || !draft.companyName) {
      setError("Enter a role and company.");
      return;
    }
    if (draft.companyWebsite && !parseCompanyWebsite(draft.companyWebsite)) {
      setError("Enter a company domain or an HTTP or HTTPS website.");
      return;
    }
    if (draft.url && draft.url !== job.url && !listingUrl(draft.url)) {
      setError("Enter an HTTP or HTTPS job listing URL.");
      return;
    }
    void run(async () => {
      await update(job.id, draft);
      setView("details");
    });
  }

  const title =
    view === "edit"
      ? "Edit application"
      : view === "delete"
        ? "Delete application?"
        : "Application";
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
          <Drawer.Popup className="job-panel" aria-labelledby={formId + "title"}>
            {phone && <span aria-hidden className="job-panel-handle" />}
            <header className="job-panel-bar">
              <span className="job-panel-bar-title">
                {view === "details" ? (
                  <Briefcase aria-hidden />
                ) : view === "edit" ? (
                  <Pen aria-hidden />
                ) : (
                  <Bin aria-hidden />
                )}
                <span id={view === "details" ? undefined : formId + "title"}>{title}</span>
              </span>
              {view === "details" && (
                <MoreActions job={job} onDelete={() => show("delete")} />
              )}
              <Drawer.Close
                aria-label="Close"
                disabled={busy}
                render={<Button variant="ghost" size="icon-sm" />}
              >
                <X aria-hidden />
              </Drawer.Close>
            </header>
            <div ref={body} className="job-panel-body">
              {view === "details" ? (
                <Details
                  job={job}
                  edit={() => show("edit")}
                  titleId={formId + "title"}
                  busy={busy}
                  move={(status) =>
                    run(async () => {
                      await move(job.id, status);
                    })
                  }
                  addNote={(note) =>
                    run(async () => {
                      const notes = [job.notes?.trim(), note].filter(Boolean).join("\n\n");
                      await update(job.id, { ...draftOf(job), notes });
                    })
                  }
                />
              ) : view === "edit" ? (
                <JobForm id={formId} job={job} submit={submit} busy={busy} />
              ) : (
                <div className="grid gap-4">
                  <div className="job-summary">
                    <p className="font-medium wrap-anywhere">
                      {job.title} at {job.companyName}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      This application, its notes and its links will be removed from your board.
                    </p>
                  </div>
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive-foreground">
                  {error}
                </p>
              )}
            </div>
            {view !== "details" && (
              <footer className="job-panel-footer">
                <Button
                  data-safe-action
                  variant="outline"
                  disabled={busy}
                  onClick={() => show("details")}
                >
                  Cancel
                </Button>
                {view === "edit" ? (
                  <Button form={formId} type="submit" disabled={busy}>
                    {busy ? "Saving…" : "Save changes"}
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await remove(job.id);
                        close();
                      })
                    }
                  >
                    Delete application
                  </Button>
                )}
              </footer>
            )}
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function MoreActions({ job, onDelete }: { job: Job; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const listing = listingUrl(job.url);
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
          {listing && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                void copyText(listing.href, "Posting link copied.");
              }}
            >
              <Copy aria-hidden />
              Copy posting link
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen(false);
              void copyText(`${job.title} · ${job.companyName}`, "Role and company copied.");
            }}
          >
            <Briefcase aria-hidden />
            Copy role and company
          </Button>
          <Button
            variant="destructive-outline"
            size="sm"
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            <Bin aria-hidden />
            Delete application
          </Button>
        </div>
      </PopoverPopup>
    </Popover>
  );
}

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Could not copy. Select the text to copy it.");
  }
}

function Details({
  job,
  edit,
  titleId,
  busy,
  move,
  addNote,
}: {
  job: Job;
  edit: () => void;
  titleId: string;
  busy: boolean;
  move: (status: string) => Promise<void>;
  addNote: (note: string) => Promise<void>;
}) {
  const [now] = useState(() => Date.now());
  const [noting, setNoting] = useState(false);
  const notesId = useId();
  const listing = listingUrl(job.url);
  const website = parseCompanyWebsite(job.companyWebsite);
  const stage = stageAppearance(job.status);
  const StageIcon = stage.icon;
  const arrangement =
    arrangements[job.remoteType ?? ""] ?? job.remoteType ?? undefined;
  const updated =
    job.updatedAt && job.updatedAt - job.createdAt > 60_000 ? job.updatedAt : undefined;

  const facts: { icon: ReactNode; label: string; value: ReactNode }[] = [
    {
      icon: <Buildings aria-hidden />,
      label: "Company",
      value: website ? (
        <a href={website.href} target="_blank" rel="noopener noreferrer" className="text-link">
          {job.companyName}
        </a>
      ) : (
        job.companyName
      ),
    },
  ];
  if (website)
    facts.push({
      icon: <Globe aria-hidden />,
      label: "Website",
      value: (
        <a href={website.href} target="_blank" rel="noopener noreferrer" className="text-link">
          {website.hostname.replace(/^www\./, "")}
        </a>
      ),
    });
  if (job.location) facts.push({ icon: <MapPin aria-hidden />, label: "Location", value: job.location });
  if (arrangement) facts.push({ icon: <Laptop aria-hidden />, label: "Work setup", value: arrangement });
  if (job.salary) facts.push({ icon: <MoneyBag aria-hidden />, label: "Salary", value: job.salary });
  if (listing)
    facts.push({
      icon: <Link aria-hidden />,
      label: "Posting",
      value: (
        <a href={listing.href} target="_blank" rel="noopener noreferrer" className="text-link">
          {listing.hostname.replace(/^www\./, "")}
        </a>
      ),
    });
  if (job.source) facts.push({ icon: <Signpost aria-hidden />, label: "Source", value: job.source });
  facts.push({ icon: <Calendar aria-hidden />, label: "Added", value: fullDate.format(job.createdAt) });

  const timeline = [
    updated && {
      icon: <History aria-hidden />,
      title: "Updated",
      detail: `Now in ${stageName(job.status)}`,
      at: updated,
    },
    job.appliedAt && {
      icon: <ArrowUpRight aria-hidden />,
      title: "Applied",
      detail: job.companyName,
      at: job.appliedAt,
    },
    {
      icon: <Briefcase aria-hidden />,
      title: "Added to your board",
      detail: job.source ? "From " + job.source : listing ? "From " + listing.hostname.replace(/^www\./, "") : "Added by hand",
      at: job.createdAt,
    },
  ].filter((entry) => !!entry);

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <CompanyAvatar
          name={job.companyName}
          website={job.companyWebsite}
          className="size-14 rounded-2xl text-lg"
        />
        <div className="grid gap-1">
          <Drawer.Title id={titleId} className="job-panel-title">
            {job.title}
          </Drawer.Title>
          <Drawer.Description className="text-sm text-muted-foreground wrap-anywhere">
            {[job.companyName, job.location].filter(Boolean).join(" · ")}
          </Drawer.Description>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={stageBadge[job.status] ?? "outline"} size="lg">
            <StageIcon aria-hidden />
            {stageName(job.status)}
          </Badge>
          {arrangement && (
            <Badge variant="outline" size="lg">
              {arrangement}
            </Badge>
          )}
          {job.salary && (
            <Badge variant="outline" size="lg">
              {job.salary}
            </Badge>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SelectParts.Root<string>
          value={job.status}
          items={[...new Set([...stages, job.status])].map((s) => ({ value: s, label: stageName(s) }))}
          disabled={busy}
          onValueChange={(value) => {
            if (value && value !== job.status) void move(value);
          }}
        >
          <SelectParts.Trigger
            aria-label={`Stage: ${stageName(job.status)}. Change stage`}
            render={<Button variant="outline" size="sm" />}
          >
            <ChevronsUpDown aria-hidden />
            Move stage
          </SelectParts.Trigger>
          <SelectPopup>
            {[...new Set([...stages, job.status])].map((s) => (
              <SelectItem key={s} value={s}>
                {stageName(s)}
              </SelectItem>
            ))}
          </SelectPopup>
        </SelectParts.Root>
        {listing && (
          <a
            href={listing.href}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowUpRight aria-hidden />
            Open posting
          </a>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-expanded={noting}
          aria-controls={notesId}
          onClick={() => setNoting(true)}
        >
          <StickyNotePlus aria-hidden />
          Add note
        </Button>
        <Button variant="outline" size="sm" onClick={edit}>
          <Pen aria-hidden />
          Edit
        </Button>
      </div>

      <section className="job-summary" aria-label="Where this application stands">
        <div className="flex items-center justify-between gap-3">
          <span className={cn("job-stage-dot", stage.tone)}>{stageName(job.status)}</span>
          <span className="text-sm text-muted-foreground">
            Added {ago(job.createdAt, now)}
          </span>
        </div>
        <p className="font-medium">{stage.description}</p>
        <Progress status={job.status} />
        <p className="text-sm text-muted-foreground">
          {updated
            ? `Last changed ${ago(updated, now)}, on ${fullDate.format(updated)}.`
            : `No changes since you added it on ${fullDate.format(job.createdAt)}.`}
        </p>
      </section>

      <section className="job-section" aria-labelledby={notesId + "details"}>
        <div className="job-section-heading">
          <h3 id={notesId + "details"}>Details</h3>
        </div>
        <dl className="job-facts">
          {facts.map(({ icon, label, value }) => (
            <div key={label} className="job-fact">
              <dt>
                {icon}
                {label}
              </dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="job-section" aria-labelledby={notesId + "heading"}>
        <div className="job-section-heading">
          <h3 id={notesId + "heading"}>Notes</h3>
          {!noting && (
            <Button size="xs" variant="ghost" onClick={() => setNoting(true)}>
              Add note
            </Button>
          )}
        </div>
        {job.notes ? (
          <p className="job-notes">{job.notes}</p>
        ) : (
          !noting && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <StickyNote aria-hidden className="size-4 shrink-0" />
              Keep interview prep, names and follow-ups here.
            </p>
          )
        )}
        <div id={notesId} hidden={!noting}>
          {noting && (
            <NoteComposer
              busy={busy}
              cancel={() => setNoting(false)}
              save={async (note) => {
                await addNote(note);
                setNoting(false);
              }}
            />
          )}
        </div>
      </section>

      <JobConnection job={job} />

      <section className="job-section" aria-labelledby={notesId + "timeline"}>
        <div className="job-section-heading">
          <h3 id={notesId + "timeline"}>Timeline</h3>
        </div>
        <ol className="job-timeline">
          {timeline.map((entry) => (
            <li key={entry.title}>
              <span className="job-timeline-icon">{entry.icon}</span>
              <span className="grid min-w-0">
                <span className="font-medium">{entry.title}</span>
                <span className="truncate text-sm text-muted-foreground">{entry.detail}</span>
              </span>
              <time
                dateTime={new Date(entry.at).toISOString()}
                title={fullDate.format(entry.at)}
                className="text-sm whitespace-nowrap text-muted-foreground"
              >
                <Clock aria-hidden className="me-1 inline size-3.5 align-[-0.125em]" />
                {ago(entry.at, now)}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Progress({ status }: { status: string }) {
  const closed = closedStages.has(status);
  const reached = progressStages.indexOf(status as (typeof progressStages)[number]);
  return (
    <ol className="job-progress" aria-label={closed ? `Closed as ${stageName(status)}` : "Application progress"}>
      {progressStages.map((step, index) => (
        <li
          key={step}
          data-state={closed ? "closed" : index < reached ? "done" : index === reached ? "current" : "upcoming"}
          aria-current={index === reached ? "step" : undefined}
        >
          <span aria-hidden className="job-progress-bar" />
          <span className="job-progress-label">{stageName(step)}</span>
        </li>
      ))}
    </ol>
  );
}

function NoteComposer({
  busy,
  save,
  cancel,
}: {
  busy: boolean;
  save: (note: string) => Promise<void>;
  cancel: () => void;
}) {
  const [text, setText] = useState("");
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);
  return (
    <form
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) void save(text.trim());
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        New note
      </label>
      <Textarea
        id={id}
        ref={field}
        value={text}
        placeholder="For example: Recruiter call went well, send the portfolio by Friday."
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            if (text.trim()) void save(text.trim());
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={cancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy || !text.trim()}>
          {busy ? "Saving…" : "Save note"}
        </Button>
      </div>
    </form>
  );
}
