import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "@keyline-icons/react/duotone";
import { cvsOptions } from "../../data/cvs";
import type { Job } from "../../data/jobs";
import { canOpenLibrary } from "../../data/library-account";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import { SelectItem } from "../ui/select";
import { LogoLoader } from "../animations/logo-loader";
import { PickerField } from "./picker-field";
import { PanelSection, fullDate } from "./side-panel";

/** The resume sent for a job, shown in its panel with a picker to change it. */
export function JobResume({
  job,
  busy,
  save,
}: {
  job: Job;
  busy: boolean;
  save: (cvVersionId: string) => Promise<void>;
}) {
  const { store } = useWorkspace();
  const available = canOpenLibrary(store);
  const resumes = useQuery({ ...cvsOptions(store), enabled: available });
  const [choosing, setChoosing] = useState(false);
  if (!available) return null;
  const current = resumes.data?.find((cv) => cv.id === job.cvVersionId);
  return (
    <PanelSection
      title="Resume sent"
      action={
        <Button
          size="xs"
          variant="ghost"
          aria-expanded={choosing}
          disabled={busy || !resumes.data}
          onClick={() => setChoosing(!choosing)}
        >
          {choosing ? "Done" : job.cvVersionId ? "Change" : "Choose resume"}
        </Button>
      }
    >
      {current ? (
        <div className="job-record">
          <span aria-hidden className="job-timeline-icon">
            <FileText />
          </span>
          <span className="grid min-w-0">
            <Link
              to="/resume"
              search={{ selected: current.id }}
              className="job-record-link truncate font-medium"
            >
              {current.name}
            </Link>
            <span className="text-sm text-muted-foreground">
              Uploaded {fullDate.format(current.createdAt)}
            </span>
          </span>
        </div>
      ) : job.cvVersionId && resumes.isPending ? (
        <LogoLoader placement="inline" label="Loading resume" />
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileText aria-hidden className="size-4 shrink-0" />
          {resumes.isError
            ? "Could not load your resumes."
            : job.cvVersionId
              ? "The resume sent is no longer in your library."
              : resumes.data?.length
                ? "Choose the resume version you sent, so you know what they read."
                : "Upload a resume on the Resume page to attach it here."}
        </p>
      )}
      {resumes.isError && (
        <div>
          <Button variant="outline" size="sm" onClick={() => void resumes.refetch()}>
            Retry loading resumes
          </Button>
        </div>
      )}
      {choosing && resumes.data && (
        <div className="grid min-w-0 gap-3 rounded-xl border bg-card p-3">
          <ResumePicker
            value={job.cvVersionId}
            resumes={resumes.data}
            disabled={busy}
            onChange={(value) => {
              if (value === (job.cvVersionId ?? "")) return;
              void save(value).then(() => setChoosing(false));
            }}
          />
        </div>
      )}
    </PanelSection>
  );
}

/** Pick one resume version, or none. With a name, it posts as cvVersionId in a form. */
export function ResumePicker({
  value,
  resumes,
  name,
  disabled,
  onChange,
}: {
  value?: string;
  resumes?: { id: string; name: string }[];
  name?: string;
  disabled?: boolean;
  onChange?: (value: string) => void;
}) {
  const missing = value && !resumes?.some((cv) => cv.id === value);
  return (
    <PickerField
      layout="field"
      label="Resume sent"
      placeholder="Choose the resume you sent"
      name={name}
      value={onChange ? (value ?? null) : undefined}
      defaultValue={onChange ? undefined : (value ?? null)}
      isDisabled={disabled || !resumes}
      onChange={(next) => onChange?.(next ?? "")}
    >
      <SelectItem value="">No resume</SelectItem>
      {missing && (
        <SelectItem value={value} disabled>
          {resumes ? "Resume no longer available" : "Loading resumes…"}
        </SelectItem>
      )}
      {resumes?.map((cv) => (
        <SelectItem key={cv.id} value={cv.id}>
          {cv.name}
        </SelectItem>
      ))}
    </PickerField>
  );
}
