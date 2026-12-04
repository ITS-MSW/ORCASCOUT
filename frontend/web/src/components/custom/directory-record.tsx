import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Briefcase,
  CalendarClock,
  Copy,
  FileText,
  Globe,
  Link2,
  Mail,
  Phone,
  Tag,
  Users,
} from "@keyline-icons/react/duotone";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import type { Directory, DirectoryEntry } from "../../data/directory";
import type { Job } from "../../data/jobs";
import { coverTints, paletteIndex } from "../../lib/card-palette";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DialogTitle } from "../ui/dialog";
import { CompanyAvatar } from "./company-avatar";
import { safeProfileUrl } from "./directory-editor";

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Mail;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1 py-3 sm:grid-cols-[8.25rem_minmax(0,1fr)] sm:gap-3">
      <dt className="flex items-center gap-2 self-start text-sm text-muted-foreground">
        <Icon size={16} aria-hidden />
        {label}
      </dt>
      <dd className="min-w-0 wrap-anywhere ps-6 text-sm leading-5 sm:ps-0">
        {children}
      </dd>
    </div>
  );
}

const linkStyle =
  "rounded-sm font-medium underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-2";

export function DirectoryRecord({
  entry,
  directory,
  jobs,
  onSelect,
  onCopy,
}: {
  entry: DirectoryEntry;
  directory: Directory;
  jobs: Job[];
  onSelect: (entry: DirectoryEntry) => void;
  onCopy: (email: string, anchor: HTMLAnchorElement | null) => void;
}) {
  const company =
    entry.kind === "company"
      ? entry
      : directory.companies.find((item) => item.id === entry.companyId);
  const website =
    entry.kind === "company" ? parseCompanyWebsite(entry.website) : undefined;
  const emails =
    entry.kind === "company" ? entry.emails : entry.email ? [entry.email] : [];
  const profiles =
    entry.kind === "company"
      ? (entry.linkedInProfiles ?? [])
      : entry.linkedIn
        ? [entry.linkedIn]
        : [];
  const contacts =
    entry.kind === "company"
      ? directory.contacts.filter((item) => item.companyId === entry.id)
      : [];
  const relatedJobs = jobs.filter(
    (job) =>
      (entry.kind === "company" ? job.emailDbCompanyId : job.contactId) ===
      entry.id,
  );

  return (
    <>
      <div
        aria-hidden
        className={cn(
          "relative isolate grid h-28 place-items-center overflow-hidden rounded-xl sm:h-32",
          coverTints[paletteIndex(entry.id, coverTints.length)],
        )}
      >
        <span className="directory-sky absolute inset-0 bg-linear-to-r from-chart-1/65 via-chart-4/65 to-info/65" />
        <span className="directory-sky absolute inset-x-0 bottom-0 h-3/5 rotate-180 bg-linear-to-r from-info/35 to-chart-1/40" />
        <span className="relative grid size-16 place-items-center rounded-2xl bg-card shadow-md ring-1 ring-foreground/10 sm:size-20">
          <CompanyAvatar
            name={entry.name}
            website={company?.website}
            className="size-10 rounded-lg text-lg sm:size-12"
          />
        </span>
      </div>
      <div className="mt-5 mb-3 min-w-0">
        <DialogTitle>
          <span className="block wrap-anywhere text-2xl leading-tight tracking-tight">
            {entry.name}
          </span>
        </DialogTitle>
        {entry.kind === "contact" && (entry.position || company) && (
          <p className="mt-1 wrap-anywhere text-sm text-muted-foreground">
            {entry.position}
            {entry.position && company && " · "}
            {company && (
              <button
                type="button"
                className={linkStyle}
                onClick={() => onSelect(company)}
              >
                {company.name}
              </button>
            )}
          </p>
        )}
      </div>
      <dl className="divide-y divide-border/70 border-t">
        {website && (
          <DetailRow icon={Globe} label="Website">
            <a
              className={linkStyle}
              href={website.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {website.hostname}
            </a>
          </DetailRow>
        )}
        {emails.length > 0 && (
          <DetailRow icon={Mail} label="Email">
            <ul className="grid gap-1">
              {emails.map((email) => (
                <li
                  key={email}
                  className="flex items-center justify-between gap-2"
                >
                  <a
                    className={linkStyle}
                    href={`mailto:${encodeURIComponent(email)}`}
                  >
                    {email}
                  </a>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Copy ${email}`}
                    onClick={(event) =>
                      onCopy(
                        email,
                        event.currentTarget.parentElement?.querySelector("a") ??
                          null,
                      )
                    }
                  >
                    <Copy aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </DetailRow>
        )}
        {entry.kind === "contact" && entry.phone && (
          <DetailRow icon={Phone} label="Phone">
            <a
              className={linkStyle}
              href={`tel:${encodeURIComponent(entry.phone)}`}
            >
              {entry.phone}
            </a>
          </DetailRow>
        )}
        {profiles.length > 0 && (
          <DetailRow icon={Link2} label="LinkedIn">
            <ul className="grid gap-2">
              {profiles.map((url) => {
                const href = safeProfileUrl(url);
                return (
                  <li key={url}>
                    {href ? (
                      <a
                        className={linkStyle}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {url.replace(/^https?:\/\/(?:www\.)?/i, "")}
                      </a>
                    ) : (
                      url
                    )}
                  </li>
                );
              })}
            </ul>
          </DetailRow>
        )}
        {entry.kind === "contact" && (
          <DetailRow icon={CalendarClock} label="Last contacted">
            {entry.lastContact ? (
              <time dateTime={new Date(entry.lastContact).toISOString()}>
                {new Date(entry.lastContact).toLocaleString()}
              </time>
            ) : (
              "Never"
            )}
          </DetailRow>
        )}
        {!!entry.tags?.length && (
          <DetailRow icon={Tag} label="Tags">
            <ul className="flex flex-wrap gap-1">
              {entry.tags.map((tag, i) => (
                <li
                  key={i}
                  className="max-w-full rounded-md bg-muted px-2 py-0.5 text-xs"
                >
                  {tag}
                </li>
              ))}
            </ul>
          </DetailRow>
        )}
        {entry.notes && (
          <DetailRow icon={FileText} label="Notes">
            <p className="whitespace-pre-wrap">{entry.notes}</p>
          </DetailRow>
        )}
        {entry.kind === "company" && (
          <DetailRow
            icon={Users}
            label={
              contacts.length ? `Contacts (${contacts.length})` : "Contacts"
            }
          >
            {contacts.length ? (
              <ul className="grid gap-2">
                {contacts.map((contact) => (
                  <li key={contact.id}>
                    <button
                      type="button"
                      className={cn(linkStyle, "text-start")}
                      onClick={() => onSelect(contact)}
                    >
                      {contact.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted-foreground">No linked contacts</span>
            )}
          </DetailRow>
        )}
        <DetailRow
          icon={Briefcase}
          label={
            relatedJobs.length
              ? `Related jobs (${relatedJobs.length})`
              : "Related jobs"
          }
        >
          {relatedJobs.length ? (
            <ul className="grid gap-2">
              {relatedJobs.map((job) => (
                <li key={job.id}>
                  <Link
                    to="/jobs"
                    search={{ selected: job.id }}
                    className={linkStyle}
                  >
                    {job.title} · {job.companyName}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-muted-foreground">No linked jobs</span>
          )}
        </DetailRow>
      </dl>
    </>
  );
}
