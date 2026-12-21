import { useRef, useState, type FormEvent } from "react";
import { ConvexError } from "convex/values";
import { maxPostingLength } from "@orcascout/backend/job-import-text";
import { postingSource } from "@orcascout/backend/job-import-source";
import { useQuery } from "@tanstack/react-query";
import { previewJob, type JobPreview } from "../../data/job-import";
import { cvsOptions } from "../../data/cvs";
import { canOpenLibrary } from "../../data/library-account";
import type { Job } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { SelectItem } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { PickerField } from "./picker-field";
import { ResumePicker } from "./job-resume";

export const arrangements: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};
const fields = {
  title: ["Role", "Product designer"],
  companyName: ["Company", "Acme Studio"],
  companyWebsite: ["Company website (optional)", "stripe.com"],
  location: ["Location", "Casablanca, Morocco"],
  salary: ["Salary", "MAD 20,000 per month"],
  url: [
    "Job listing URL",
    "https://job-boards.greenhouse.io/figma/jobs/5426468004",
  ],
} as const;
const blank = {
  title: "",
  companyName: "",
  companyWebsite: "",
  location: "",
  salary: "",
  url: "",
  notes: "",
  remoteType: "",
};
type Draft = typeof blank;

function toDraft(job?: Job): Draft {
  return {
    title: job?.title ?? "",
    companyName: job?.companyName ?? "",
    companyWebsite: job?.companyWebsite ?? "",
    location: job?.location ?? "",
    salary: job?.salary ?? "",
    url: job?.url ?? "",
    notes: job?.notes ?? "",
    remoteType: job?.remoteType ?? "",
  };
}

export function JobForm({
  job,
  id,
  submit,
  busy,
}: {
  job?: Job;
  id: string;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  busy: boolean;
}) {
  const { store } = useWorkspace();
  const library = canOpenLibrary(store);
  const resumes = useQuery({ ...cvsOptions(store), enabled: library });
  const [draft, setDraft] = useState(() => toDraft(job));
  const edited = useRef(new Set<keyof Draft>());
  const version = useRef(0);
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");

  function resetRequest() {
    version.current++;
    setLoading(false);
    setInfo("");
    setError("");
  }
  function change(name: keyof Draft, value: string) {
    if (name === "url") resetRequest();
    edited.current.add(name);
    setDraft((current) => ({ ...current, [name]: value }));
  }
  function merge(result: JobPreview) {
    const updated = {
      title: result.title,
      companyName: result.companyName,
      location: result.location,
      salary: result.salary,
      notes: result.description,
      remoteType:
        Object.keys(arrangements).find(
          (key) => arrangements[key] === result.remoteType,
        ) ?? "",
    };
    setDraft((current) => {
      const next = { ...current };
      if (!edited.current.has("companyWebsite")) next.companyWebsite = result.companyWebsite ?? "";
      const source = postingSource(paste ? current.url : result.url);
      if (source?.kind === "indeed" || (!paste && source?.kind === "linkedin"))
        next.url = source.listing;
      for (const key of Object.keys(updated) as (keyof typeof updated)[]) {
        if (!edited.current.has(key)) next[key] = updated[key];
      }
      return next;
    });
    const incomplete = Object.values(updated).some((value) => !value);
    const quota =
      result.enrichment === "quota"
        ? " AI quota reached."
        : result.enrichment === "unavailable"
          ? " AI extraction unavailable."
          : "";
    setInfo(
      (incomplete
        ? "Partial import. Review the fields and fill in missing details."
        : "Imported. Review the fields before saving.") + quota,
    );
  }
  async function load() {
    const ticket = ++version.current;
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const result = await previewJob(
        store,
        paste ? { text: text.trim(), url: postingSource(draft.url)?.listing } : { url: draft.url.trim() },
      );
      if (version.current === ticket) merge(result);
    } catch (cause) {
      if (version.current !== ticket) return;
      if (!paste) setPaste(true);
      setError(
        cause instanceof ConvexError && typeof cause.data === "string"
          ? cause.data
          : paste
            ? "Could not import the description. Try again or enter the fields manually."
            : "Could not read this listing. Paste its job description instead.",
      );
    } finally {
      if (version.current === ticket) setLoading(false);
    }
  }
  function textField(name: keyof typeof fields) {
    const [label, placeholder] = fields[name];
    return (
      <Field>
        <FieldLabel>{label}</FieldLabel>
        <Input
          name={name}
          value={draft[name]}
          onChange={(event) => change(name, event.target.value)}
          required={name === "title" || name === "companyName"}
          placeholder={placeholder}
          inputMode={name === "url" || name === "companyWebsite" ? "url" : "text"}
          onKeyDown={(event) => {
            if (!job && !paste && name === "url" && event.key === "Enter") {
              event.preventDefault();
              if (draft.url.trim() && !loading) void load();
            }
          }}
        />
      </Field>
    );
  }

  return (
    <form id={id} onSubmit={submit} className="grid gap-5">
      {!job && (
        <div className="grid gap-3">
          {textField("url")}
          {paste && (
            <Field>
              <FieldLabel>Job description</FieldLabel>
              <Textarea
                rows={4}
                maxLength={maxPostingLength}
                value={text}
                placeholder="Paste the job title, company, location and description"
                onChange={(event) => {
                  resetRequest();
                  setText(event.target.value);
                }}
              />
            </Field>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              loading={loading}
              disabled={busy || !(paste ? text : draft.url).trim()}
              onClick={() => void load()}
            >
              {paste ? "Import description" : "Auto-fill from URL"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                resetRequest();
                setPaste(!paste);
              }}
            >
              {paste ? "Use URL instead" : "Paste description"}
            </Button>
          </div>
          {info && <output>{info}</output>}
          {error && <p role="alert">{error}</p>}
        </div>
      )}
      {textField("title")}
      <div className="grid items-end gap-4 @sm:grid-cols-2">
        {textField("companyName")}
        {textField("companyWebsite")}
      </div>
      <div className="grid items-end gap-4 @sm:grid-cols-2">
        {textField("location")}
        <PickerField
          layout="field"
          label="Work arrangement"
          placeholder="Choose a work arrangement"
          name="remoteType"
          value={draft.remoteType || null}
          onChange={(value) => change("remoteType", value ?? "")}
        >
          <SelectItem value="">Not specified</SelectItem>
          {job?.remoteType && !Object.hasOwn(arrangements, job.remoteType) && (
            <SelectItem value={job.remoteType}>{job.remoteType}</SelectItem>
          )}
          {Object.entries(arrangements).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </PickerField>
        {textField("salary")}
      </div>
      {job && textField("url")}
      {library && (
        <ResumePicker name="cvVersionId" value={job?.cvVersionId} resumes={resumes.data} />
      )}
      <Field>
        <FieldLabel>Notes</FieldLabel>
        <Textarea
          name="notes"
          value={draft.notes}
          onChange={(event) => change("notes", event.target.value)}
          rows={3}
          placeholder="Follow up with the hiring manager on Friday"
        />
      </Field>
    </form>
  );
}
