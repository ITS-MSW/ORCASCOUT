import { Copy, Mail } from "@keyline-icons/react/duotone";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { useRef } from "react";
import { toast } from "sonner";
import type { DirectoryEntry } from "../../data/directory";
import { coverTints, paletteIndex } from "../../lib/card-palette";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { DialogTrigger } from "../ui/dialog";
import { CompanyAvatar } from "./company-avatar";

const contactDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function DirectoryCard({ entry, employer, contactCount, jobCount, search, select }: {
  entry: DirectoryEntry;
  employer?: string;
  contactCount: number;
  jobCount: number;
  search: string;
  select: (entry: DirectoryEntry) => void;
}) {
  const company = entry.kind === "company";
  const addresses = company ? entry.emails : entry.email ? [entry.email] : [];
  const term = search.trim().toLowerCase();
  const email = addresses.find((value) => value.toLowerCase().includes(term)) ?? addresses[0];
  const subtitle = company ? parseCompanyWebsite(entry.website)?.hostname : [entry.position, employer].filter(Boolean).join(" · ");
  const addressLink = useRef<HTMLAnchorElement>(null);
  const detailsId = "directory-details-" + entry.kind + "-" + entry.id;

  async function copyAddress() {
    if (!email || !addressLink.current) return;
    try {
      if (navigator.clipboard) await navigator.clipboard.writeText(email);
      else {
        // Plain HTTP on the LAN has no Clipboard API. Copy the visible address.
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(addressLink.current);
        selection?.removeAllRanges();
        selection?.addRange(range);
        if (!selection || !document.execCommand("copy")) throw new Error("Copy unavailable");
        selection.removeAllRanges();
      }
      toast.success("Email copied.");
    } catch {
      toast.error("Could not copy. Select the email address to copy it.");
    }
  }

  return (
    <li className="flex min-w-0 flex-col rounded-3xl border bg-card p-1.5 text-card-foreground shadow-xs">
      <div className={cn("relative flex flex-1 flex-col justify-between gap-4 rounded-2xl p-4", coverTints[paletteIndex(entry.id, coverTints.length)])}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 text-xs font-medium tabular-nums">
            <span className="rounded-full bg-card/85 px-2.5 py-1">
              {company
                ? contactCount + (contactCount === 1 ? " contact" : " contacts")
                : entry.lastContact ? "Contacted " + contactDate.format(entry.lastContact) : "No outreach logged"}
            </span>
            {jobCount > 0 && <span className="rounded-full bg-card/85 px-2.5 py-1">{jobCount} {jobCount === 1 ? "job" : "jobs"}</span>}
          </div>
          <CompanyAvatar name={entry.name} website={company ? entry.website : undefined} className="size-10 rounded-xl bg-card text-sm text-card-foreground" />
        </div>
        <div>
          <h3 className="text-xl leading-tight font-semibold tracking-tight">
            <label htmlFor={detailsId} className="cursor-pointer wrap-anywhere after:absolute after:inset-0">{entry.name}</label>
          </h3>
          {subtitle && <p className="mt-1 wrap-anywhere text-sm">{subtitle}</p>}
        </div>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-2">
        {email ? (
          <div className="flex min-w-0 items-center gap-1">
            <a ref={addressLink} href={"mailto:" + encodeURIComponent(email)} className="min-w-0 truncate rounded-sm text-sm underline-offset-4 hover:underline focus-visible:outline-2" title={email}>{email}</a>
            <Button size="icon-sm" variant="ghost" aria-label={"Copy " + email} title="Copy email address" onClick={() => void copyAddress()}><Copy aria-hidden /></Button>
          </div>
        ) : <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Mail aria-hidden className="size-4" />No email saved</span>}
        <DialogTrigger id={detailsId} render={<Button size="sm" />} aria-label={"Details for " + entry.name} onClick={() => select(entry)}>Details</DialogTrigger>
      </div>
    </li>
  );
}
