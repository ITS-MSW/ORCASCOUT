import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Select as SelectParts } from "@base-ui/react/select";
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
  Pen,
  Signpost,
  StickyNote,
  StickyNotePlus,
  Bin,
} from "@keyline-icons/react/duotone";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { cn } from "@/lib/utils";
import { Badge } from "../ui/badge";
import { Button, buttonVariants } from "../ui/button";
import { SelectItem, SelectPopup } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { stageAppearance } from "../devl/jobs-pipeline";
import { stages, stageName, type Job, type NewJob } from "../../data/jobs";
import { CompanyAvatar } from "./company-avatar";
import { JobConnection } from "./job-connection";
import { JobForm, arrangements } from "./job-form";
import { JobResume } from "./job-resume";
import { StageBadge } from "./stage-badge";
import {
  Facts,
  MoreMenu,
  PanelDescription,
  PanelSection,
  PanelTitle,
  SidePanel,
  SidePanelBody,
  SidePanelFooter,
  ago,
  copyText,
  fullDate,
  type Fact,
} from "./side-panel";

type View = "details" | "edit" | "delete";
const progressStages = ["saved", "applied", "interview", "offer"] as const;
const closedStages = new Set(["rejected", "ghosted", "archived"]);

function listingUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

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
  const [view, setView] = useState<View>("details");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();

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
      // Present only when the resume picker is on the form and ready.
      cvVersionId: data.has("cvVersionId") ? val("cvVersionId") : undefined,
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

  const listing = listingUrl(job.url);
  const errorLine = error && (
    <p role="alert" className="text-sm text-destructive-foreground">
      {error}
    </p>
  );
  return (
    <SidePanel
      label={view === "edit" ? "Edit application" : view === "delete" ? "Delete application?" : "Application"}
      icon={view === "details" ? <Briefcase aria-hidden /> : view === "edit" ? <Pen aria-hidden /> : <Bin aria-hidden />}
      labelledBy={view === "details" ? formId + "title" : undefined}
      busy={busy}
      close={close}
      actions={
        view === "details" && (
          <MoreMenu
            items={[
              ...(listing
                ? [{ label: "Copy posting link", icon: <Copy aria-hidden />, run: () => void copyText(listing.href, "Posting link copied.") }]
                : []),
              {
                label: "Copy role and company",
                icon: <Briefcase aria-hidden />,
                run: () => void copyText(`${job.title} · ${job.companyName}`, "Role and company copied."),
              },
              { label: "Delete application", icon: <Bin aria-hidden />, destructive: true, run: () => show("delete") },
            ]}
          />
        )
      }
    >
      {view === "details" ? (
        <SidePanelBody key="details">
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
            setResume={(cvVersionId) =>
              run(async () => {
                await update(job.id, { ...draftOf(job), cvVersionId });
              })
            }
          />
          {errorLine}
        </SidePanelBody>
      ) : (
        <>
          <SidePanelBody key={view} focus={view === "edit" ? "field" : "safe"}>
            {view === "edit" ? (
              <JobForm id={formId} job={job} submit={submit} busy={busy} />
            ) : (
              <div className="job-summary">
                <p className="font-medium wrap-anywhere">
                  {job.title} at {job.companyName}
                </p>
                <p className="text-sm text-muted-foreground">
                  This application, its notes and its links will be removed from your board.
                </p>
              </div>
            )}
            {errorLine}
          </SidePanelBody>
          <SidePanelFooter>
            <Button data-safe-action variant="outline" disabled={busy} onClick={() => show("details")}>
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
          </SidePanelFooter>
        </>
      )}
    </SidePanel>
  );
}

function Details({
  job,
  edit,
  titleId,
  busy,
  move,
  addNote,
  setResume,
}: {
  job: Job;
  edit: () => void;
  titleId: string;
  busy: boolean;
  move: (status: string) => Promise<void>;
  addNote: (note: string) => Promise<void>;
  setResume: (cvVersionId: string) => Promise<void>;
}) {
  const [now] = useState(() => Date.now());
  const [noting, setNoting] = useState(false);
  const notesId = useId();
  const listing = listingUrl(job.url);
  const website = parseCompanyWebsite(job.companyWebsite);
  const stage = stageAppearance(job.status);
  const arrangement =
    arrangements[job.remoteType ?? ""] ?? job.remoteType ?? undefined;
  const updated =
    job.updatedAt && job.updatedAt - job.createdAt > 60_000 ? job.updatedAt : undefined;

  const facts: Fact[] = [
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
          <PanelTitle id={titleId}>{job.title}</PanelTitle>
          <PanelDescription>
            {[job.companyName, job.location].filter(Boolean).join(" · ")}
          </PanelDescription>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StageBadge status={job.status} size="lg" />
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

      <PanelSection title="Details">
        <Facts facts={facts} />
      </PanelSection>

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

      <JobResume job={job} busy={busy} save={setResume} />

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
