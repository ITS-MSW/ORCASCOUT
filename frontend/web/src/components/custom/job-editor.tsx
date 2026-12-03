import { useState, type FormEvent } from "react";
import { Label, TextField } from "react-aria-components";
import { Dialog, DialogTitle, DialogDescription } from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { SelectItem } from "../ui/select";
import { PickerField } from "./picker-field";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { stages, stageName, type Job, type NewJob } from "../../data/jobs";
import { JobConnection } from "./job-connection";

const fields = [
  {
    name: "title",
    label: "Role",
    placeholder: "Product designer",
    required: true,
  },
  {
    name: "companyName",
    label: "Company",
    placeholder: "Acme Studio",
    required: true,
  },
  { name: "location", label: "Location", placeholder: "Casablanca, Morocco" },
  { name: "salary", label: "Salary", placeholder: "MAD 20,000 per month" },
  {
    name: "url",
    label: "Job listing URL",
    placeholder: "https://company.com/careers/designer",
  },
] as const;
const arrangements: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};
function listingUrl(value?: string) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return undefined;
  }
}
export default function JobEditor({
  job,
  close,
  save,
  move,
  update,
  remove,
}: {
  job?: Job;
  close: () => void;
  save: (draft: NewJob) => Promise<void>;
  move: (id: string, status: string) => Promise<void>;
  update: (id: string, draft: NewJob) => Promise<void>;
  remove: (id: string) => Promise<void>;
}) {
  const [view, setView] = useState<"details" | "edit" | "delete">(
    job ? "details" : "edit",
  );
  const [stage, setStage] = useState(job?.status ?? "saved");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const listing = listingUrl(job?.url);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await action();
    } catch {
      setError("Could not save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const val = (key: string) => String(data.get(key) ?? "").trim();
    const draft = {
      title: val("title"),
      companyName: val("companyName"),
      location: val("location"),
      url: val("url"),
      remoteType: val("remoteType"),
      salary: val("salary"),
      notes: val("notes"),
    };
    if (!draft.title || !draft.companyName) {
      setError("Enter a role and company.");
      return;
    }
    if (draft.url && draft.url !== job?.url && !listingUrl(draft.url)) {
      setError("Enter an HTTP or HTTPS job listing URL.");
      return;
    }
    void run(async () => {
      if (job) {
        await update(job.id, draft);
        setView("details");
      } else {
        await save(draft);
        close();
      }
    });
  }
  function show(next: typeof view) {
    setError("");
    setView(next);
  }
  return (
    <Dialog
      isOpen
      isDismissable={!busy}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      showCloseButton={false}
    >
      <div className="grid max-h-[calc(100dvh-4rem)] gap-4 overflow-y-auto px-1 py-1">
        <DialogTitle>
          {view === "delete"
            ? "Delete application?"
            : view === "edit"
              ? job
                ? "Edit application"
                : "Add a job"
              : job?.title}
        </DialogTitle>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {view === "delete" && job ? (
          <>
            <DialogDescription>
              {job.title} at {job.companyName} will be removed from your board.
            </DialogDescription>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                isDisabled={busy}
                onPress={() => show("details")}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                isDisabled={busy}
                onPress={() =>
                  void run(async () => {
                    await remove(job.id);
                    close();
                  })
                }
              >
                Delete application
              </Button>
            </div>
          </>
        ) : view === "details" && job ? (
          <>
            <DialogDescription>{job.companyName}</DialogDescription>
            <dl className="grid gap-3">
              {(
                [
                  ["Location", job.location],
                  [
                    "Work arrangement",
                    arrangements[job.remoteType ?? ""] ?? job.remoteType,
                  ],
                  ["Salary", job.salary],
                  ["Notes", job.notes],
                ] as const
              ).map(
                ([name, value]) =>
                  value && (
                    <div key={name}>
                      <dt className="text-xs text-muted-foreground">{name}</dt>
                      <dd className="whitespace-pre-wrap wrap-anywhere">
                        {value}
                      </dd>
                    </div>
                  ),
              )}
            </dl>
            {listing && (
              <a
                href={listing}
                target="_blank"
                rel="noopener noreferrer"
                className="text-link"
              >
                Open original listing
              </a>
            )}
            <div className="editor">
              <PickerField label="Stage" placeholder="Choose a stage" value={stage}
                isDisabled={busy} onChange={(value) => { if (typeof value === "string") setStage(value); }}>
                {[...new Set([...stages, job.status])].map((s) => (
                  <SelectItem key={s} id={s}>{stageName(s)}</SelectItem>
                ))}
              </PickerField>
            </div>
            {stage !== job.status && (
              <Button
                isDisabled={busy}
                onPress={() =>
                  void run(async () => {
                    await move(job.id, stage);
                    close();
                  })
                }
              >
                Save stage
              </Button>
            )}
            <JobConnection job={job} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="destructive" onPress={() => show("delete")}>
                Delete
              </Button>
              <Button variant="outline" className="ms-auto" onPress={close}>
                Close
              </Button>
              <Button onPress={() => show("edit")}>Edit application</Button>
            </div>
          </>
        ) : (
          <form className="editor" onSubmit={submit}>
            {fields.map((field) => (
              <TextField
                className="grid gap-1"
                key={field.name}
                name={field.name}
                defaultValue={job?.[field.name] ?? ""}
                isRequired={"required" in field}
              >
                <Label>{field.label}</Label>
                <Input
                  placeholder={field.placeholder}
                  inputMode={field.name === "url" ? "url" : "text"}
                />
              </TextField>
            ))}
            <PickerField label="Work arrangement" placeholder="Choose a work arrangement"
              name="remoteType" defaultValue={job?.remoteType || null}>
              <SelectItem id="">Not specified</SelectItem>
              {job?.remoteType && !Object.hasOwn(arrangements, job.remoteType) && (
                <SelectItem id={job.remoteType}>{job.remoteType}</SelectItem>
              )}
              {Object.entries(arrangements).map(([value, label]) => (
                <SelectItem key={value} id={value}>{label}</SelectItem>
              ))}
            </PickerField>
            <TextField
              className="grid gap-1"
              name="notes"
              defaultValue={job?.notes ?? ""}
            >
              <Label>Notes</Label>
              <Textarea
                rows={3}
                placeholder="Follow up with the hiring manager on Friday"
              />
            </TextField>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                isDisabled={busy}
                onPress={() => (job ? show("details") : close())}
              >
                Cancel
              </Button>
              <Button type="submit" isDisabled={busy}>
                {busy ? "Saving…" : job ? "Save changes" : "Add job"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  );
}
