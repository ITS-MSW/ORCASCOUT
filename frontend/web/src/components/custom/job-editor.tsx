import { useState, type FormEvent } from "react";
import { Label, TextField } from "react-aria-components";
import { Dialog, DialogTitle, DialogDescription } from "../ui/dialog";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { stages, stageName, type Job, type NewJob } from "../../data/jobs";
export default function JobEditor({
  job,
  close,
  save,
  move,
}: {
  job?: Job;
  close: () => void;
  save: (draft: NewJob) => Promise<void>;
  move: (id: string, status: string) => Promise<void>;
}) {
  const [stage, setStage] = useState(job?.status ?? "saved");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const val = (name: string) => String(fields.get(name) ?? "").trim();
    if (!job && (!val("title") || !val("company"))) {
      setError("Enter a role and company.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      if (job) {
        if (stage !== job.status) await move(job.id, stage);
      } else {
        await save({
          title: val("title"),
          companyName: val("company"),
          location: val("location") || undefined,
        });
      }
      close();
    } catch {
      setError(
        "Could not save this application. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      isOpen
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
      isDismissable={!busy}
      showCloseButton={false}
    >
      <DialogTitle>{job ? job.title : "Add a job"}</DialogTitle>
      <DialogDescription>
        {job
          ? [job.companyName, job.location].filter(Boolean).join(" · ")
          : "Save an opportunity to the first stage of your board."}
      </DialogDescription>
      <form className="editor" onSubmit={submit}>
        {job ? (
          <label>
            Stage
            <select value={stage} onChange={(e) => setStage(e.target.value)}>
              {[...new Set([...stages, job.status])].map((v) => (
                <option key={v} value={v}>
                  {stageName(v)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <TextField name="title" isRequired>
              <Label>Role</Label>
              <Input required maxLength={180} placeholder="Product designer" />
            </TextField>
            <TextField name="company" isRequired>
              <Label>Company</Label>
              <Input required maxLength={180} />
            </TextField>
            <TextField name="location">
              <Label>
                Location <span>(optional)</span>
              </Label>
              <Input maxLength={180} />
            </TextField>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            isDisabled={busy}
            onPress={close}
          >
            Cancel
          </Button>
          <Button type="submit" isDisabled={busy}>
            {busy ? "Saving…" : job ? "Save changes" : "Add job"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
