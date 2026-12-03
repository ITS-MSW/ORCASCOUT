import { useState } from "react";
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
import { Dialog, DialogTitle } from "../ui/dialog";
import { safeProfileUrl } from "./directory-editor";

export function DirectoryDetails({
  entry,
  directory,
  jobs,
  onClose,
  onEdit,
  onSelect,
}: {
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
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const isCompany = entry.kind === "company";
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
    setFeedback("");
    try {
      if (action === "log") await logContact(store, entry.id);
      else await removeEntry(store, entry);
      await Promise.all([
        cache.invalidateQueries({ queryKey: directoryOptions(store).queryKey }),
        ...(action === "delete"
          ? [cache.invalidateQueries({ queryKey: jobsOptions(store).queryKey })]
          : []),
      ]);
      if (action === "delete") onClose();
      else setFeedback("Contact logged.");
    } catch {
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
      setFeedback("Email copied.");
      setError("");
    } catch {
      setError("Could not copy. Select the email address to copy it.");
      setFeedback("");
    }
  }
  return (
    <Dialog
      isOpen
      showCloseButton={!busy && !confirm}
      isDismissable={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogTitle>
        {confirm ? `Delete ${entry.name}?` : entry.name}
      </DialogTitle>
      {confirm ? (
        <>
          <p>
            {isCompany
              ? "Related contacts and jobs will keep their records and lose this company link."
              : "Related jobs will keep their records and lose this contact link."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              isDisabled={busy}
              onPress={() => setConfirm(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              isDisabled={busy}
              onPress={() => void run("delete")}
            >
              Delete {entry.kind}
            </Button>
          </div>
        </>
      ) : (
        <>
          {!isCompany && (
            <div className="grid gap-2">
              {entry.position && <p>{entry.position}</p>}
              {company && (
                <p>
                  Company{" "}
                  <Button variant="link" onPress={() => onSelect(company)}>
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
                      onPress={() => void copy(email)}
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
              <p className="whitespace-pre-wrap break-words">{entry.notes}</p>
            </section>
          )}
          {isCompany && (
            <section>
              <h3 className="font-semibold">Contacts ({contacts.length})</h3>
              <ul>
                {contacts.map((c) => (
                  <li key={c.id}>
                    <Button variant="link" onPress={() => onSelect(c)}>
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
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            {!isCompany && (
              <Button isDisabled={busy} onPress={() => void run("log")}>
                Log contact
              </Button>
            )}
            <Button variant="outline" isDisabled={busy} onPress={onEdit}>
              Edit {entry.kind}
            </Button>
            <Button
              variant="destructive"
              isDisabled={busy}
              onPress={() => {
                setConfirm(true);
                setError("");
                setFeedback("");
              }}
            >
              Delete
            </Button>
          </div>
        </>
      )}
      {feedback && <output>{feedback}</output>}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
