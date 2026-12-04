import { useId, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { directoryOptions } from "../../data/directory";
import { jobsOptions, type DirectoryLink, type Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { SelectGroup, SelectItem, SelectGroupLabel } from "../ui/select";
import { PickerField } from "./picker-field";
import { Copy, Mail, User } from "@keyline-icons/react/duotone";
import { Button } from "../ui/button";
import { Dialog, DialogTrigger } from "../ui/dialog";
import { DirectoryEditor } from "./directory-editor";

export function JobConnection({ job }: { job: Job }) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const directory = useQuery(directoryOptions(store));
  const [creating, setCreating] = useState<DirectoryLink["kind"] | null>(null);
  const panelId = useId();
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
    <section className="grid min-w-0 gap-3 rounded-lg bg-muted/50 p-3 @sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Email DB connection</h3>
        <Button
          size="sm"
          variant="outline"
          aria-expanded={expanded}
          aria-controls={panelId}
          disabled={busy}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Done" : hasLink ? "Manage" : "Link entry"}
        </Button>
      </div>
      {linked.map((entry) => {
        const Icon = entry.kind === "contact" ? User : Mail;
        const emails =
          entry.kind === "contact"
            ? entry.email
              ? [entry.email]
              : []
            : entry.emails;
        return (
          <div key={key(entry)} className="flex min-w-0 items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
              <Icon size={16} aria-hidden />
            </span>
            <div className="grid min-w-0 flex-1 gap-0.5">
              <p className="font-medium wrap-anywhere">{entry.name}</p>
              {emails.map((email) => (
                <div key={email} className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 text-sm text-muted-foreground wrap-anywhere">
                    {email}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Copy email ${email}`}
                    onClick={() => void copy(email)}
                  >
                    <Copy aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {(!hasLink || missingLink) && (
        <p className="text-sm text-muted-foreground">
          {!hasLink
            ? "No linked contact or company."
            : directory.isPending
              ? "Loading connection…"
              : directory.isError
                ? "Could not load the connection."
                : "Linked entry unavailable."}
        </p>
      )}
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
            <div className="grid min-w-0 gap-3">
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
