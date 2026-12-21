import { useId, useState, type FormEvent } from "react";
import {
  Dialog,
  DialogPopup,
  DialogTitle,
  DialogHeader,
  DialogPanel,
  DialogFooter,
  DialogClose,
} from "../ui/dialog";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import { Button } from "../ui/button";
import type { NewJob } from "../../data/jobs";
import { JobForm } from "./job-form";

function listingUrl(value: string) {
  try {
    return ["https:", "http:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Add a job. Existing applications open in the job details panel. */
export default function JobEditor({
  close,
  save,
}: {
  close: () => void;
  save: (draft: NewJob) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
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
      event.currentTarget.querySelector<HTMLInputElement>('input[name="companyWebsite"]')?.focus();
      return;
    }
    if (draft.url && !listingUrl(draft.url)) {
      setError("Enter an HTTP or HTTPS job listing URL.");
      return;
    }
    if (busy) return;
    setError("");
    setBusy(true);
    void save(draft)
      .then(close)
      .catch(() => setError("Could not save your changes. Try again."))
      .finally(() => setBusy(false));
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup closeProps={{ disabled: busy }}>
        <DialogHeader>
          <DialogTitle>Add a job</DialogTitle>
        </DialogHeader>
        <DialogPanel>
          <div className="@container grid gap-4">
            <JobForm id={formId} submit={submit} busy={busy} />
          </div>
          {error && (
            <p role="alert" className="text-destructive-foreground">
              {error}
            </p>
          )}
        </DialogPanel>
        <DialogFooter>
          <DialogClose disabled={busy} render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button form={formId} type="submit" disabled={busy}>
            {busy ? "Saving…" : "Add job"}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
