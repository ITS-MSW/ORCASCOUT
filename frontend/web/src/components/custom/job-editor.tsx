import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Field, FieldLabel } from "../ui/field";
import {
  Dialog,
  DialogPopup,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { Textarea } from "../ui/textarea";
import { SelectItem } from "../ui/select";
import { PickerField } from "./picker-field";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { stages, stageName, type Job, type NewJob } from "../../data/jobs";
import { useDialogFocus } from "./use-dialog-focus";
import { JobConnection } from "./job-connection";

const textFields = {
  title: ["Role", "Product designer"],
  companyName: ["Company", "Acme Studio"],
  location: ["Location", "Casablanca, Morocco"],
  salary: ["Salary", "MAD 20,000 per month"],
  url: ["Job listing URL", "https://acme.com/jobs/design"],
} as const;

function JobField({ name, job }: { name: keyof typeof textFields; job?: Job }) {
  const [label, placeholder] = textFields[name];
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Input
        name={name}
        defaultValue={job?.[name] ?? ""}
        required={name === "title" || name === "companyName"}
        placeholder={placeholder}
        inputMode={name === "url" ? "url" : "text"}
      />
    </Field>
  );
}
const addedDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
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
  const focus = useDialogFocus(
    job ? '[role="combobox"]' : 'input[name="title"]',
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
  const formId = useId();
  const content = useRef<HTMLDivElement>(null);
  const editAction = useRef<HTMLButtonElement>(null);
  const deleteAction = useRef<HTMLButtonElement>(null);
  const safeAction = useRef<HTMLButtonElement>(null);
  const previousView = useRef(view);
  useLayoutEffect(() => {
    const from = previousView.current;
    if (view === from) return;
    previousView.current = view;
    content.current?.scrollTo(0, 0);
    const target =
      view === "edit"
        ? content.current?.querySelector<HTMLInputElement>(
            'input[name="title"]',
          )
        : view === "delete"
          ? safeAction.current
          : from === "delete"
            ? deleteAction.current
            : editAction.current;
    target?.focus({ preventScroll: true });
  }, [view]);

  const dirtyStage = job && stage !== job.status;
  const facts = job
    ? [
        ["Location", job.location],
        [
          "Work arrangement",
          arrangements[job.remoteType ?? ""] ?? job.remoteType,
        ],
        ["Salary", job.salary],
        ["Date added", addedDate.format(job.createdAt)],
      ]
    : [];
  return (
    <Dialog
      open
      disablePointerDismissal={busy}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogPopup
        {...focus}
        showCloseButton={false}
        className={view === "delete" ? undefined : "sm:max-w-xl"}
      >
        <div className="@container grid max-h-[calc(100dvh-4rem)] min-w-0 grid-rows-[minmax(0,1fr)_auto]">
          <div
            ref={content}
            className="grid min-w-0 content-start gap-6 overflow-y-auto overscroll-contain p-5 pb-1 @sm:p-6 @sm:pb-2"
          >
            <header className="grid items-start gap-3 @sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0 space-y-1.5 wrap-anywhere">
                <DialogTitle>
                  <span className="block text-xl leading-tight font-semibold tracking-tight @sm:text-2xl">
                    {view === "delete"
                      ? "Delete application?"
                      : view === "edit"
                        ? job
                          ? "Edit application"
                          : "Add a job"
                        : job?.title}
                  </span>
                </DialogTitle>
                {job && view === "details" && (
                  <DialogDescription>{job.companyName}</DialogDescription>
                )}
              </div>
              {job && view === "details" && (
                <PickerField
                  layout="field"
                  label="Stage"
                  placeholder="Choose a stage"
                  value={stage}
                  isDisabled={busy}
                  onChange={(value) => {
                    if (typeof value === "string") setStage(value);
                  }}
                >
                  {[...new Set([...stages, job.status])].map((s) => (
                    <SelectItem key={s} value={s}>
                      {stageName(s)}
                    </SelectItem>
                  ))}
                </PickerField>
              )}
            </header>
            {view === "delete" && job ? (
              <DialogDescription>
                <span className="wrap-anywhere">
                  {job.title} at {job.companyName} will be removed from your
                  board.
                </span>
              </DialogDescription>
            ) : view === "details" && job ? (
              <>
                <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-x-5 gap-y-4">
                  {facts.map(
                    ([name, value]) =>
                      value && (
                        <div
                          key={name}
                          className="grid min-w-0 content-start gap-1"
                        >
                          <dt className="text-xs text-muted-foreground">
                            {name}
                          </dt>
                          <dd className="font-medium whitespace-pre-wrap wrap-anywhere">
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
                    className="text-link justify-self-start"
                  >
                    Open original listing
                  </a>
                )}
                {job.notes && (
                  <section className="grid gap-1.5">
                    <h3 className="text-sm font-medium">Notes</h3>
                    <p className="whitespace-pre-wrap wrap-anywhere">
                      {job.notes}
                    </p>
                  </section>
                )}
                <JobConnection job={job} />
              </>
            ) : (
              <form id={formId} onSubmit={submit} className="grid gap-5">
                <div className="grid items-end gap-4 @sm:grid-cols-2">
                  <JobField name="title" job={job} />
                  <JobField name="companyName" job={job} />
                </div>
                <div className="grid items-end gap-4 @sm:grid-cols-2">
                  <JobField name="location" job={job} />
                  <PickerField
                    layout="field"
                    label="Work arrangement"
                    placeholder="Choose a work arrangement"
                    name="remoteType"
                    defaultValue={job?.remoteType || null}
                  >
                    <SelectItem value="">Not specified</SelectItem>
                    {job?.remoteType &&
                      !Object.hasOwn(arrangements, job.remoteType) && (
                        <SelectItem value={job.remoteType}>
                          {job.remoteType}
                        </SelectItem>
                      )}
                    {Object.entries(arrangements).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </PickerField>
                  <JobField name="salary" job={job} />
                </div>
                <JobField name="url" job={job} />
                <Field>
                  <FieldLabel>Notes</FieldLabel>
                  <Textarea
                    name="notes"
                    defaultValue={job?.notes ?? ""}
                    rows={3}
                    placeholder="Follow up with the hiring manager on Friday"
                  />
                </Field>
              </form>
            )}
          </div>
          <footer className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-4 @md:px-6">
            {error && (
              <p role="alert" className="basis-full text-destructive-foreground">
                {error}
              </p>
            )}
            {view === "details" && job ? (
              <>
                <div className="me-auto">
                  <Button
                    ref={deleteAction}
                    variant="ghost"
                    disabled={busy}
                    onClick={() => show("delete")}
                  >
                    Delete
                  </Button>
                </div>
                <Button variant="outline" disabled={busy} onClick={close}>
                  Close
                </Button>
                {dirtyStage ? (
                  <Button
                    ref={editAction}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await move(job.id, stage);
                        close();
                      })
                    }
                  >
                    {busy ? "Saving…" : "Save stage"}
                  </Button>
                ) : (
                  <Button ref={editAction} onClick={() => show("edit")}>
                    Edit application
                  </Button>
                )}
              </>
            ) : view === "delete" && job ? (
              <>
                <Button
                  ref={safeAction}
                  variant="outline"
                  disabled={busy}
                  onClick={() => show("details")}
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await remove(job.id);
                      close();
                    })
                  }
                >
                  Delete application
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => (job ? show("details") : close())}
                >
                  Cancel
                </Button>
                <Button form={formId} type="submit" disabled={busy}>
                  {busy ? "Saving…" : job ? "Save changes" : "Add job"}
                </Button>
              </>
            )}
          </footer>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
