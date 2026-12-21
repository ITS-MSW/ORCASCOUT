import { toast } from "sonner";
import { useId, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bin,
  Buildings,
  Calendar,
  CalendarClock,
  Copy,
  Globe,
  Link2,
  Mail,
  Pen,
  Phone,
  StickyNote,
  User,
} from "@keyline-icons/react/duotone";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { copyEmail } from "../../lib/copy-email";
import {
  directoryOptions,
  logContact,
  removeEntry,
  type Directory,
  type DirectoryEntry,
} from "../../data/directory";
import { jobsOptions, type Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Badge } from "../ui/badge";
import { Button, buttonVariants } from "../ui/button";
import { CompanyAvatar } from "./company-avatar";
import { DirectoryEditor, safeProfileUrl } from "./directory-editor";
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

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function DirectoryDetails({
  entry,
  directory,
  jobs,
  onClose,
  onSelect,
  busy,
  setBusy,
}: {
  busy: boolean;
  setBusy: (busy: boolean) => void;
  entry: DirectoryEntry;
  directory: Directory;
  jobs: Job[];
  onClose: () => void;
  onSelect: (entry: DirectoryEntry) => void;
}) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const [view, setView] = useState<View>("details");
  const [error, setError] = useState("");
  const titleId = useId();
  const isCompany = entry.kind === "company";
  const emails = isCompany ? entry.emails : entry.email ? [entry.email] : [];

  async function run(action: "log" | "delete") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (action === "log") await logContact(store, entry.id);
      else await removeEntry(store, entry);
      await Promise.all([
        cache.invalidateQueries({ queryKey: directoryOptions(store).queryKey }),
        ...(action === "delete"
          ? [cache.invalidateQueries({ queryKey: jobsOptions(store).queryKey })]
          : []),
      ]);
      toast.success(action === "log" ? "Contact logged." : "Entry deleted.");
      if (action === "delete") onClose();
    } catch {
      toast.error(action === "delete" ? "Could not delete this entry." : "Could not log contact.");
      setError(
        action === "delete"
          ? "Could not delete this entry. Try again."
          : "Could not log contact. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function show(next: View) {
    setError("");
    setView(next);
  }

  const errorLine = error && (
    <p role="alert" className="text-sm text-destructive-foreground">
      {error}
    </p>
  );
  const Icon = isCompany ? Buildings : User;
  return (
    <SidePanel
      label={
        view === "edit"
          ? `Edit ${entry.kind}`
          : view === "delete"
            ? `Delete ${entry.kind}?`
            : isCompany
              ? "Company"
              : "Contact"
      }
      icon={view === "edit" ? <Pen aria-hidden /> : view === "delete" ? <Bin aria-hidden /> : <Icon aria-hidden />}
      labelledBy={view === "details" ? titleId : undefined}
      busy={busy}
      close={onClose}
      actions={
        view === "details" && (
          <MoreMenu
            items={[
              ...(emails.length
                ? [{
                    label: emails.length > 1 ? "Copy all emails" : "Copy email",
                    icon: <Copy aria-hidden />,
                    run: () => void copyText(emails.join(", "), emails.length > 1 ? "Emails copied." : "Email copied."),
                  }]
                : []),
              { label: "Copy name", icon: <Icon aria-hidden />, run: () => void copyText(entry.name, "Name copied.") },
              { label: `Delete ${entry.kind}`, icon: <Bin aria-hidden />, destructive: true, run: () => show("delete") },
            ]}
          />
        )
      }
    >
      {view === "details" ? (
        <SidePanelBody key="details">
          <Record
            entry={entry}
            directory={directory}
            jobs={jobs}
            titleId={titleId}
            busy={busy}
            onSelect={onSelect}
            edit={() => show("edit")}
            log={() => void run("log")}
          />
          {errorLine}
        </SidePanelBody>
      ) : view === "edit" ? (
        <DirectoryEditor
          kind={entry.kind}
          entry={entry}
          busy={busy}
          setBusy={setBusy}
          panel={{ cancel: () => show("details") }}
          onSaved={() => show("details")}
        />
      ) : (
        <>
          <SidePanelBody key="delete" focus="safe">
            <div className="job-summary">
              <p className="font-medium wrap-anywhere">{entry.name}</p>
              <p className="text-sm text-muted-foreground">
                {isCompany
                  ? "Related contacts and jobs will keep their records and lose this company link."
                  : "Related jobs will keep their records and lose this contact link."}
              </p>
            </div>
            {errorLine}
          </SidePanelBody>
          <SidePanelFooter>
            <Button data-safe-action variant="outline" disabled={busy} onClick={() => show("details")}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void run("delete")}>
              Delete {entry.kind}
            </Button>
          </SidePanelFooter>
        </>
      )}
    </SidePanel>
  );
}

function Record({
  entry,
  directory,
  jobs,
  titleId,
  busy,
  onSelect,
  edit,
  log,
}: {
  entry: DirectoryEntry;
  directory: Directory;
  jobs: Job[];
  titleId: string;
  busy: boolean;
  onSelect: (entry: DirectoryEntry) => void;
  edit: () => void;
  log: () => void;
}) {
  const [now] = useState(() => Date.now());
  const isCompany = entry.kind === "company";
  const company = isCompany
    ? entry
    : directory.companies.find((item) => item.id === entry.companyId);
  const website = parseCompanyWebsite(company?.website);
  const emails = isCompany ? entry.emails : entry.email ? [entry.email] : [];
  const profiles = isCompany
    ? (entry.linkedInProfiles ?? [])
    : entry.linkedIn
      ? [entry.linkedIn]
      : [];
  const profile = profiles.map(safeProfileUrl).find(Boolean);
  const contacts = isCompany
    ? directory.contacts.filter((item) => item.companyId === entry.id)
    : [];
  const relatedJobs = jobs.filter(
    (job) => (isCompany ? job.emailDbCompanyId : job.contactId) === entry.id,
  );

  async function copy(email: string, anchor: Element | null) {
    try {
      await copyEmail(email, anchor instanceof HTMLAnchorElement ? anchor : null);
      toast.success("Email copied.");
    } catch {
      toast.error("Could not copy. Select the email address to copy it.");
    }
  }

  const facts: Fact[] = [];
  if (!isCompany && entry.position)
    facts.push({ icon: <User aria-hidden />, label: "Role", value: entry.position });
  if (!isCompany && company)
    facts.push({
      icon: <Buildings aria-hidden />,
      label: "Company",
      value: (
        <button type="button" className="text-start text-link" onClick={() => onSelect(company)}>
          {company.name}
        </button>
      ),
    });
  if (isCompany && website)
    facts.push({
      icon: <Globe aria-hidden />,
      label: "Website",
      value: (
        <a href={website.href} target="_blank" rel="noopener noreferrer" className="text-link">
          {website.hostname.replace(/^www\./, "")}
        </a>
      ),
    });
  if (emails.length)
    facts.push({
      icon: <Mail aria-hidden />,
      label: emails.length > 1 ? "Emails" : "Email",
      value: (
        <ul className="grid gap-1">
          {emails.map((email) => (
            <li key={email} className="flex min-w-0 items-center gap-1">
              <a href={"mailto:" + encodeURIComponent(email)} className="min-w-0 text-link wrap-anywhere">
                {email}
              </a>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Copy email ${email}`}
                onClick={(event) => void copy(email, event.currentTarget.previousElementSibling)}
              >
                <Copy aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ),
    });
  if (!isCompany && entry.phone)
    facts.push({
      icon: <Phone aria-hidden />,
      label: "Phone",
      value: (
        <a href={"tel:" + encodeURIComponent(entry.phone)} className="text-link">
          {entry.phone}
        </a>
      ),
    });
  if (profiles.length)
    facts.push({
      icon: <Link2 aria-hidden />,
      label: "LinkedIn",
      value: (
        <ul className="grid gap-1">
          {profiles.map((url) => {
            const href = safeProfileUrl(url);
            const shown = url.replace(/^https?:\/\/(?:www\.)?/i, "");
            return (
              <li key={url}>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="text-link">
                    {shown}
                  </a>
                ) : (
                  shown
                )}
              </li>
            );
          })}
        </ul>
      ),
    });
  facts.push({ icon: <Calendar aria-hidden />, label: "Added", value: fullDate.format(entry.createdAt) });

  const subtitle = isCompany
    ? website?.hostname.replace(/^www\./, "")
    : [entry.position, company?.name].filter(Boolean).join(" · ");
  const quick: ReactNode[] = [];
  if (emails[0])
    quick.push(
      <a key="write" href={"mailto:" + encodeURIComponent(emails[0])} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <Mail aria-hidden />
        Write email
      </a>,
    );
  if (isCompany && website)
    quick.push(
      <a key="site" href={website.href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
        <ArrowUpRight aria-hidden />
        Open website
      </a>,
    );
  if (profile)
    quick.push(
      <a key="linkedin" href={profile} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
        <Link2 aria-hidden />
        LinkedIn
      </a>,
    );
  if (!isCompany)
    quick.push(
      <Button key="log" variant="outline" size="sm" disabled={busy} onClick={log}>
        <CalendarClock aria-hidden />
        Log contact
      </Button>,
    );
  quick.push(
    <Button key="edit" variant="outline" size="sm" disabled={busy} onClick={edit}>
      <Pen aria-hidden />
      Edit
    </Button>,
  );

  return (
    <div className="grid gap-6">
      <section className="grid gap-3">
        <CompanyAvatar name={entry.name} website={company?.website} className="size-14 rounded-2xl text-lg" />
        <div className="grid gap-1">
          <PanelTitle id={titleId}>{entry.name}</PanelTitle>
          {subtitle && <PanelDescription>{subtitle}</PanelDescription>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {isCompany && (
            <Badge variant="outline" size="lg">
              {plural(contacts.length, "contact", "contacts")}
            </Badge>
          )}
          <Badge variant="outline" size="lg">
            {plural(relatedJobs.length, "job", "jobs")}
          </Badge>
          {entry.tags?.map((tag) => (
            <Badge key={tag} variant="secondary" size="lg">
              {tag}
            </Badge>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{quick}</div>

      {!isCompany && (
        <section className="job-summary" aria-label="Outreach">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-medium">
              <CalendarClock aria-hidden className="size-4" />
              Last contacted
            </span>
            <span className="text-sm text-muted-foreground">
              {entry.lastContact ? ago(entry.lastContact, now) : "Never"}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            {entry.lastContact
              ? `You last logged contact on ${fullDate.format(entry.lastContact)}.`
              : "Use Log contact after you write or call, so you know when to follow up."}
          </p>
        </section>
      )}

      <PanelSection title="Details">
        <Facts facts={facts} />
      </PanelSection>

      <PanelSection title="Notes">
        {entry.notes ? (
          <p className="job-notes">{entry.notes}</p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <StickyNote aria-hidden className="size-4 shrink-0" />
            Use Edit to keep context, names and next steps here.
          </p>
        )}
      </PanelSection>

      {isCompany && (
        <PanelSection title={contacts.length ? `Contacts (${contacts.length})` : "Contacts"}>
          {contacts.length ? (
            <ul className="job-records">
              {contacts.map((contact) => (
                <li key={contact.id} className="job-record">
                  <CompanyAvatar name={contact.name} className="size-8 rounded-lg text-xs" />
                  <span className="grid min-w-0">
                    <button type="button" className="job-record-link truncate text-start font-medium" onClick={() => onSelect(contact)}>
                      {contact.name}
                    </button>
                    {(contact.position || contact.email) && (
                      <span className="truncate text-muted-foreground">{contact.position || contact.email}</span>
                    )}
                  </span>
                  <span />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Contacts you link to this company show here.</p>
          )}
        </PanelSection>
      )}

      <PanelSection title={relatedJobs.length ? `Linked jobs (${relatedJobs.length})` : "Linked jobs"}>
        {relatedJobs.length ? (
          <ul className="job-records">
            {relatedJobs.map((job) => (
              <li key={job.id} className="job-record">
                <CompanyAvatar name={job.companyName} website={job.companyWebsite ?? company?.website} className="size-8 rounded-lg text-xs" />
                <span className="grid min-w-0">
                  <Link to="/jobs" search={{ selected: job.id }} className="job-record-link truncate font-medium">
                    {job.title}
                  </Link>
                  <span className="truncate text-muted-foreground">{job.companyName}</span>
                </span>
                <StageBadge status={job.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Link this {entry.kind} from a job's panel to see it here.
          </p>
        )}
      </PanelSection>
    </div>
  );
}
