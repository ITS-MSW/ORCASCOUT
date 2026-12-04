import { toast } from "sonner";
import { useRef, useState } from "react";
import { copyEmail } from "../../lib/copy-email";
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
import { DirectoryRecord } from "./directory-record";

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
  const popup = useRef<HTMLDivElement>(null);
  const isCompany = entry.kind === "company";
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
  async function copy(email: string, anchor: HTMLAnchorElement | null) {
    try {
      await copyEmail(email, anchor);
      toast.success("Email copied.");
      setError("");
    } catch {
      toast.error("Could not copy the email address.");
      setError("Could not copy. Select the email address to copy it.");
    }
  }
  return (
    <DialogPopup
      ref={popup}
      initialFocus={popup}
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
      {confirm && (
        <DialogHeader>
          <DialogTitle>Delete {entry.name}?</DialogTitle>
        </DialogHeader>
      )}
      <DialogPanel>
        {confirm ? (
          <p>
            {isCompany
              ? "Related contacts and jobs will keep their records and lose this company link."
              : "Related jobs will keep their records and lose this contact link."}
          </p>
        ) : (
          <DirectoryRecord
            entry={entry}
            directory={directory}
            jobs={jobs}
            onSelect={onSelect}
            onCopy={copy}
          />
        )}
        {error && <p role="alert">{error}</p>}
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
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <div className="me-auto">
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setConfirm(true);
                  setError("");
                }}
              >
                Delete
              </Button>
            </div>
            <Button
              variant={isCompany ? "default" : "outline"}
              size="sm"
              aria-label={`Edit ${entry.kind}`}
              disabled={busy}
              onClick={onEdit}
            >
              <span>Edit<span className="hidden sm:inline"> {entry.kind}</span></span>
            </Button>
            {!isCompany && (
              <Button size="sm" disabled={busy} onClick={() => void run("log")}>
                Log contact
              </Button>
            )}
          </div>
        )}
      </DialogFooter>
    </DialogPopup>
  );
}
