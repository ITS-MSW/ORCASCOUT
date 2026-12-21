import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { directoryOptions } from "../../data/directory";
import { jobsOptions, type DirectoryLink, type Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { SelectGroup, SelectItem, SelectGroupLabel } from "../ui/select";
import { PickerField } from "./picker-field";
import { Buildings, Copy, User } from "@keyline-icons/react/duotone";
import { LogoLoader } from "../animations/logo-loader";
import { CompanyAvatar } from "./company-avatar";
import { Button } from "../ui/button";
import { Dialog, DialogTrigger } from "../ui/dialog";
import { DirectoryEditor } from "./directory-editor";

export function JobConnection({ job }: { job: Job }) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const directory = useQuery(directoryOptions(store));
  const [creating, setCreating] = useState<DirectoryLink["kind"] | null>(null);
  const panelId = useId();
  const headingId = useId();
  const [editorBusy, setEditorBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const entries = [
    ...(directory.data?.contacts ?? []),
    ...(directory.data?.companies ?? []),
  ];
  const linked = entries.filter((e) =>
    e.kind === "contact"
      ? e.id === job.contactId
      : e.id === job.emailDbCompanyId,
  );
  const current = linked[0];
  const key = (e: DirectoryLink) => e.kind + ":" + e.id;
  const hasLink = Boolean(job.contactId || job.emailDbCompanyId);
  async function choose(target: DirectoryLink | null) {
    setBusy(true);
    setMessage("");
    try {
      await store.link(job.id, target);
      await Promise.all([
        cache.invalidateQueries({ queryKey: jobsOptions(store).queryKey }),
        cache.invalidateQueries({ queryKey: directoryOptions(store).queryKey }),
      ]);
    } catch {
      setMessage("Could not change the linked entry. Try again.");
    } finally {
      setBusy(false);
    }
  }
  const missingLink =
    (job.contactId && !linked.some((entry) => entry.kind === "contact")) ||
    (job.emailDbCompanyId && !linked.some((entry) => entry.kind === "company"));
  async function copy(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setMessage("Email copied.");
    } catch {
      setMessage("Could not copy the email. Select it to copy.");
    }
  }
  return (
    <section aria-labelledby={headingId} className="job-section">
      <div className="job-section-heading">
        <h3 id={headingId}>Linked records</h3>
        <Button
          size="xs"
          variant="ghost"
          aria-expanded={expanded}
          aria-controls={panelId}
          disabled={busy}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Done" : hasLink ? "Change" : "Link entry"}
        </Button>
      </div>
      {linked.length > 0 && (
        <dl className="job-facts">
          {linked.map((entry) => {
            const Icon = entry.kind === "contact" ? User : Buildings;
            const emails =
              entry.kind === "contact"
                ? entry.email
                  ? [entry.email]
                  : []
                : entry.emails;
            return (
              <div key={key(entry)} className="job-fact">
                <dt>
                  <Icon aria-hidden />
                  {entry.kind === "contact" ? "Contact" : "Company"}
                </dt>
                <dd className="grid min-w-0 justify-items-start gap-1.5">
                  <span className="job-chip">
                    <CompanyAvatar name={entry.name} className="size-5 rounded-full text-[0.625rem]" />
                    {entry.name}
                  </span>
                  {emails.map((email) => (
                    <span key={email} className="flex min-w-0 items-center gap-1">
                      <a href={"mailto:" + email} className="min-w-0 text-sm text-link wrap-anywhere">
                        {email}
                      </a>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Copy email ${email}`}
                        onClick={() => void copy(email)}
                      >
                        <Copy aria-hidden />
                      </Button>
                    </span>
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {(!hasLink || missingLink) &&
        (hasLink && directory.isPending ? (
          <LogoLoader placement="inline" label="Loading linked records" />
        ) : (
          <p className="text-sm text-muted-foreground">
            {!hasLink
              ? "Link a contact or company from Email DB to keep their email at hand."
              : directory.isError
                ? "Could not load the linked record."
                : "The linked record is no longer available."}
          </p>
        ))}
      {directory.isError && (
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void directory.refetch()}
          >
            Retry loading connections
          </Button>
        </div>
      )}
      <Dialog
        open={Boolean(creating)}
        onOpenChange={(open) => {
          if (!open && !editorBusy) setCreating(null);
        }}
      >
        <div id={panelId} hidden={!expanded}>
          {expanded && (
            <div className="grid min-w-0 gap-3 rounded-xl border bg-card p-3">
              <PickerField
                layout="field"
                label="Contact or company"
                placeholder="Choose a contact or company"
                value={current ? key(current) : hasLink ? "unavailable" : null}
                isDisabled={!directory.data || busy}
                onChange={(value) => {
                  if (value === "") {
                    void choose(null);
                    return;
                  }
                  const target = entries.find((entry) => key(entry) === value);
                  if (target) void choose(target);
                }}
              >
                <SelectItem value="">No connection</SelectItem>
                {hasLink && !current && (
                  <SelectItem value="unavailable" disabled>
                    Unavailable entry
                  </SelectItem>
                )}
                {(["contact", "company"] as const).map((kind) => (
                  <SelectGroup key={kind}>
                    <SelectGroupLabel>
                      {kind === "contact" ? "Contacts" : "Companies"}
                    </SelectGroupLabel>
                    {entries
                      .filter((e) => e.kind === kind)
                      .map((entry) => (
                        <SelectItem key={key(entry)} value={key(entry)}>
                          {entry.name}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                ))}
              </PickerField>
              {directory.data && (
                <div className="flex flex-wrap gap-2">
                  <DialogTrigger
                    render={<Button size="sm" variant="outline" />}
                    disabled={busy}
                    onClick={() => setCreating("contact")}
                  >
                    New contact
                  </DialogTrigger>
                  <DialogTrigger
                    render={<Button size="sm" variant="outline" />}
                    disabled={busy}
                    onClick={() => setCreating("company")}
                  >
                    New company
                  </DialogTrigger>
                </div>
              )}
            </div>
          )}
        </div>
        {message && <output>{message}</output>}
        {creating && (
          <DirectoryEditor
            busy={editorBusy}
            setBusy={setEditorBusy}
            kind={creating}
            onSaved={(id) => {
              setCreating(null);
              void choose({ kind: creating, id });
            }}
          />
        )}
      </Dialog>
    </section>
  );
}
