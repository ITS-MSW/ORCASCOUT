import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { directoryOptions } from "../../data/directory";
import { jobsOptions, type DirectoryLink, type Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { SelectGroup, SelectItem, SelectLabel } from "../ui/select";
import { PickerField } from "./picker-field";
import { Button } from "../ui/button";
import { DirectoryEditor } from "./directory-editor";

export function JobConnection({ job }: { job: Job }) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const directory = useQuery(directoryOptions(store));
  const [creating, setCreating] = useState<DirectoryLink["kind"] | null>(null);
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
  return (
    <section className="editor">
      <PickerField label="Email DB connection" placeholder="Choose a contact or company"
        value={current ? key(current) : hasLink ? "unavailable" : null}
        isDisabled={!directory.data || busy}
        onChange={(value) => {
          if (value === "") { void choose(null); return; }
          const target = entries.find((entry) => key(entry) === value);
          if (target) void choose(target);
        }}>
          <SelectItem id="">No connection</SelectItem>
          {hasLink && !current && (
            <SelectItem id="unavailable" isDisabled>
              {directory.isPending
                ? "Loading connection…"
                : "Unavailable entry"}
            </SelectItem>
          )}
          {(["contact", "company"] as const).map((kind) => (
            <SelectGroup key={kind}>
              <SelectLabel>{kind === "contact" ? "Contacts" : "Companies"}</SelectLabel>
              {entries
                .filter((e) => e.kind === kind)
                .map((entry) => (
                  <SelectItem key={key(entry)} id={key(entry)}>
                    {entry.name}
                  </SelectItem>
                ))}
            </SelectGroup>
          ))}
      </PickerField>
      {directory.isError && (
        <Button variant="outline" onPress={() => void directory.refetch()}>
          Retry loading connections
        </Button>
      )}
      {linked.map(
        (entry) =>
          entry.kind === "contact" &&
          entry.email && (
            <div key={entry.id} className="flex flex-wrap items-center gap-2">
              <span className="wrap-anywhere">{entry.email}</span>
              <Button
                variant="outline"
                size="sm"
                onPress={async () => {
                  try {
                    await navigator.clipboard.writeText(entry.email!);
                    setMessage("Email copied.");
                  } catch {
                    setMessage("Could not copy the email. Select it to copy.");
                  }
                }}
              >
                Copy email
              </Button>
            </div>
          ),
      )}
      {directory.data && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            isDisabled={busy}
            onPress={() => setCreating("contact")}
          >
            New contact
          </Button>
          <Button
            size="sm"
            variant="outline"
            isDisabled={busy}
            onPress={() => setCreating("company")}
          >
            New company
          </Button>
        </div>
      )}
      {message && <output>{message}</output>}
      {creating && (
        <DirectoryEditor
          kind={creating}
          onClose={() => setCreating(null)}
          onSaved={(id) => {
            setCreating(null);
            void choose({ kind: creating, id });
          }}
        />
      )}
    </section>
  );
}
