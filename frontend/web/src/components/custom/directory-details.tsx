import { toast } from "sonner";
import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  directoryOptions,
  logContact,
  removeEntry,
  type Directory,
  type DirectoryEntry,
} from "../../data/directory";
import { jobsOptions, type Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import {
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { safeProfileUrl } from "./directory-editor";
import { CompanyAvatar } from "./company-avatar";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";

export function DirectoryDetails({
  entry,
  directory,
  jobs,
  onClose,
  onEdit,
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
  onEdit: () => void;
  onSelect: (entry: DirectoryEntry) => void;
}) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const deleted = useRef(false);
  const isCompany = entry.kind === "company";
  const website = isCompany ? parseCompanyWebsite(entry.website) : undefined;
  const contacts = isCompany
    ? directory.contacts.filter((c) => c.companyId === entry.id)
    : [];
  const company =
    !isCompany && directory.companies.find((c) => c.id === entry.companyId);
  const emails = isCompany
    ? entry.emails
    : [entry.email].filter((s): s is string => !!s);
  const profiles = isCompany
    ? (entry.linkedInProfiles ?? [])
    : entry.linkedIn
      ? [entry.linkedIn]
      : [];
  const relatedJobs = jobs.filter(
    (job) => (isCompany ? job.emailDbCompanyId : job.contactId) === entry.id,
  );

  async function run(action: "log" | "delete") {
    if (busy) return;
    setBusy(true);
    setError("");

    try {
      if (action === "log") await logContact(store, entry.id);
      else await removeEntry(store, entry);
      deleted.current = action === "delete";
      await Promise.all([
        cache.invalidateQueries({ queryKey: directoryOptions(store).queryKey }),
        ...(action === "delete"
          ? [cache.invalidateQueries({ queryKey: jobsOptions(store).queryKey })]
          : []),
      ]);
      toast.success(action === "log" ? "Contact logged." : "Entry deleted.");
      if (action === "delete") onClose();
    } catch {
      toast.error(
        action === "delete"
          ? "Could not delete this entry."
          : "Could not log contact.",
      );
      setError(
        action === "delete"
          ? "Could not delete this entry. Try again."
          : "Could not log contact. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function copy(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      toast.success("Email copied.");
      setError("");
    } catch {
      toast.error("Could not copy the email address.");
      setError("Could not copy. Select the email address to copy it.");
    }
  }
  return (
    <DialogPopup
      finalFocus={
        confirm
          ? () =>
              deleted.current
                ? document.getElementById("add-" + entry.kind)
                : true
          : undefined
      }
      closeProps={{ disabled: busy }}
    >
      <DialogHeader>
        <DialogTitle>
          {isCompany && !confirm ? (
            <span className="flex items-center gap-2">
              <CompanyAvatar
                name={entry.name}
                website={entry.website}
                className="size-8 rounded-lg text-xs"
              />
              {entry.name}
            </span>
          ) : confirm ? (
            `Delete ${entry.name}?`
          ) : (
            entry.name
          )}
        </DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-4">
          {confirm ? (
            <p>
              {isCompany
                ? "Related contacts and jobs will keep their records and lose this company link."
                : "Related jobs will keep their records and lose this contact link."}
            </p>
          ) : (
            <>
              {website && (
                <a
                  className="text-link break-all"
                  href={website.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {website.hostname}
                </a>
              )}
              {!isCompany && (
                <div className="grid gap-2">
                  {entry.position && <p>{entry.position}</p>}
                  {company && (
                    <p>
                      Company{" "}
                      <Button variant="link" onClick={() => onSelect(company)}>
                        {company.name}
                      </Button>
                    </p>
                  )}
                  {entry.phone && (
                    <p>
                      Phone{" "}
                      <a
                        className="text-link"
                        href={`tel:${encodeURIComponent(entry.phone)}`}
                      >
                        {entry.phone}
                      </a>
                    </p>
                  )}
                  <p>
                    Last contacted{" "}
                    <strong>
                      {entry.lastContact
                        ? new Date(entry.lastContact).toLocaleString()
                        : "Never"}
                    </strong>
                  </p>
                </div>
              )}
              {emails.length > 0 && (
                <section>
                  <h3 className="font-semibold">Email</h3>
                  <ul>
                    {emails.map((email) => (
                      <li
                        key={email}
                        className="flex items-center justify-between gap-3"
                      >
                        <a
                          className="text-link break-all"
                          href={`mailto:${encodeURIComponent(email)}`}
                        >
                          {email}
                        </a>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Copy ${email}`}
                          onClick={() => void copy(email)}
                        >
                          Copy
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {profiles.length > 0 && (
                <section>
                  <h3 className="font-semibold">LinkedIn</h3>
                  <ul>
                    {profiles.map((url) => (
                      <li key={url} className="break-all">
                        {safeProfileUrl(url) ? (
                          <a
                            className="text-link"
                            href={safeProfileUrl(url)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {url}
                          </a>
                        ) : (
                          url
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!!entry.tags?.length && (
                <section>
                  <h3 className="font-semibold">Tags</h3>
                  <p>{entry.tags.join(", ")}</p>
                </section>
              )}
              {entry.notes && (
                <section>
                  <h3 className="font-semibold">Notes</h3>
                  <p className="whitespace-pre-wrap break-words">
                    {entry.notes}
                  </p>
                </section>
              )}
              {isCompany && (
                <section>
                  <h3 className="font-semibold">
                    Contacts ({contacts.length})
                  </h3>
                  <ul>
                    {contacts.map((c) => (
                      <li key={c.id}>
                        <Button variant="link" onClick={() => onSelect(c)}>
                          {c.name}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section>
                <h3 className="font-semibold">
                  Related jobs ({relatedJobs.length})
                </h3>
                <ul>
                  {relatedJobs.map((job) => (
                    <li key={job.id}>
                      <Link
                        to="/jobs"
                        search={{ selected: job.id }}
                        className="text-link"
                      >
                        {job.title} · {job.companyName}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </DialogPanel>
      <DialogFooter>
        {confirm ? (
          <>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => void run("delete")}
            >
              Delete {entry.kind}
            </Button>
          </>
        ) : (
          <>
            {!isCompany && (
              <Button disabled={busy} onClick={() => void run("log")}>
                Log contact
              </Button>
            )}
            <Button variant="outline" disabled={busy} onClick={onEdit}>
              Edit {entry.kind}
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                setConfirm(true);
                setError("");
              }}
            >
              Delete
            </Button>
          </>
        )}
      </DialogFooter>
    </DialogPopup>
  );
}
