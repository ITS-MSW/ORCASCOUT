import {
  ArrowUpRight,
  Bin,
  Briefcase,
  Calendar,
  Copy,
  Download,
  FileText,
  Paperclip,
  Pen,
  Upload,
} from "@keyline-icons/react/duotone";
import { Link, getRouteApi } from "@tanstack/react-router";
import { toast } from "sonner";
import { useEffect, useId, useRef, useState } from "react";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Id } from "@orcascout/backend/dataModel";
import { cvAccept, cvExtension, cvFormatHint, cvMime, pdf, docx } from "@orcascout/backend/cv-formats";
import { jobsOptions, type BoardStore, type Job } from "../../data/jobs";
import { cvThumbnail } from "../../data/cv-thumbnail";
import {
  cvsOptions,
  fileType,
  storedFileType,
  readCvFile,
  removeCv,
  renameCv,
  uploadCv,
} from "../../data/cvs";
import type { CvVersion } from "../../data/cv-files";
import { useWorkspace } from "../../lib/workspace";
import { cn } from "../../lib/utils";
import { coverTints } from "../../lib/card-palette";
import { Badge } from "../ui/badge";
import { Button, buttonVariants } from "../ui/button";
import { Field, FieldDescription, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { Dialog, DialogTrigger } from "../ui/dialog";
import { PageHeading } from "./page-heading";
import { CvPreview } from "./cv-preview";
import { LibraryDialog, LibraryField, LibraryMessage } from "./library-fields";
import { LogoLoader } from "../animations/logo-loader";
import { CompanyAvatar } from "./company-avatar";
import { StageBadge } from "./stage-badge";
import {
  Facts,
  MoreMenu,
  PanelDescription,
  PanelSection,
  PanelTitle,
  SidePanel,
  SidePanelBody,
  copyText,
  type Fact,
} from "./side-panel";

type Operation =
  { kind: "upload" } | { kind: "rename" | "remove"; cv: CvVersion };

const resumeRoute = getRouteApi("/resume");

const uploadDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const sizeNumber = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});

function fileSize(bytes: number) {
  if (bytes < 1024) return bytes === 1 ? "1 byte" : bytes + " bytes";
  if (bytes < 1024 * 1024) return sizeNumber.format(bytes / 1024) + " KiB";
  return sizeNumber.format(bytes / (1024 * 1024)) + " MiB";
}

function DocumentIcon() {
  return (
    <span
      aria-hidden
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-muted-foreground"
    >
      <FileText className="size-5" />
    </span>
  );
}

function UploadedDate({ timestamp }: { timestamp: number }) {
  return (
    <time dateTime={new Date(timestamp).toISOString()}>
      {uploadDate.format(timestamp)}
    </time>
  );
}

function CvEditor({
  store,
  operation,
  close,
  panel,
}: {
  store: BoardStore;
  operation: Operation;
  close: () => void;
  /** Show the form in the resume's details panel. */
  panel?: { cancel: () => void };
}) {
  const fileInputId = useId();
  const cv = "cv" in operation ? operation.cv : undefined;
  const [name, setName] = useState(cv?.name ?? "");
  const [file, setFile] = useState<File>();
  const [inputError, setInputError] = useState("");
  const uploaded = useRef<Id<"_storage">>(undefined);
  const cache = useQueryClient();
  const remove = operation.kind === "remove";
  const deleted = useRef(false);
  const rename = operation.kind === "rename";
  const save = useMutation({
    mutationKey: cvsOptions(store).queryKey,
    mutationFn: async () => {
      if (cv && remove) return removeCv(store, cv.id);
      if (cv && rename) return renameCv(store, cv.id, name);
      if (!file) throw new Error("Choose a file.");
      return uploadCv(store, file, name, uploaded.current, (id) => {
        uploaded.current = id;
      });
    },
    onError: () => toast.error("Could not save this change."),
    onSuccess: async () => {
      deleted.current = remove;
      toast.success(
        remove ? "Resume deleted." : rename ? "Resume renamed." : "Resume uploaded.",
      );
      await Promise.all([
        cache.invalidateQueries({ queryKey: cvsOptions(store).queryKey }),
        // A deleted resume comes off the jobs it was sent for.
        ...(remove ? [cache.invalidateQueries({ queryKey: jobsOptions(store).queryKey })] : []),
      ]);
      close();
    },
  });
  function selectFile(value?: File) {
    setInputError("");
    setFile(undefined);
    uploaded.current = undefined;
    if (!value) return;
    try {
      fileType(value);
      setFile(value);
      if (!name.trim()) setName(value.name.replace(/\.[^.]+$/, ""));
    } catch (error) {
      setInputError(
        error instanceof Error ? error.message : cvFormatHint,
      );
    }
  }
  return (
    <LibraryDialog
      panel={panel}
      title={
        remove
          ? "Delete resume version?"
          : rename
            ? "Rename resume version"
            : "Upload resume"
      }
      submit={() => {
        if (!remove && !name.trim()) {
          setInputError("Enter a version name.");
          return;
        }
        if (!rename && !remove && !file) {
          setInputError(cvFormatHint);
          return;
        }
        setInputError("");
        save.mutate();
      }}
      action={remove ? "Delete version" : rename ? "Save name" : "Upload"}
      busy={save.isPending}
      destructive={remove}
      finalFocus={
        remove
          ? () =>
              deleted.current ? document.getElementById("upload-cv") : true
          : undefined
      }
      error={
        inputError ||
        (save.isError
          ? "Could not save this change. Check your connection and try again."
          : "")
      }
    >
      {remove ? (
        <p className="wrap-anywhere">
          Delete “{cv?.name}”{cv?.hasFile ? " and its file" : ""}? This cannot
          be undone.
        </p>
      ) : (
        <>
          {!rename && (
            <Field>
              <FieldLabel htmlFor={fileInputId}>Resume file</FieldLabel>
              <Input
                id={fileInputId}
                type="file"
                accept={cvAccept}
                required
                aria-describedby={fileInputId + "-hint"}
                onChange={(e) => selectFile(e.target.files?.[0])}
              />
              <FieldDescription id={fileInputId + "-hint"}>
                {file
                  ? fileSize(file.size) + " selected"
                  : cvFormatHint}
              </FieldDescription>
            </Field>
          )}
          <LibraryField
            label="Version name"
            placeholder="Product designer · September 2026"
            value={name}
            onChange={setName}
            required
          />
        </>
      )}
    </LibraryDialog>
  );
}

function useCvFile(store: BoardStore, cv: CvVersion) {
  const [asset, setAsset] = useState<{
    url: string;
    type: string;
    filename: string;
    bytes: number;
  }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!cv.hasFile) return;
    const controller = new AbortController();
    let url: string | undefined;
    readCvFile(store, cv.id, controller.signal)
      .then(async (blob) => {
        const type = await storedFileType(blob);
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob.slice(0, blob.size, type));
        const extension = cvExtension(type);
        const existing = cv.name.split(".").pop()?.toLowerCase();
        const filename = extension && !(cv.name.includes(".") && cvMime(existing ?? "") === type)
          ? cv.name + "." + extension : cv.name;
        setAsset({ url, type, filename, bytes: blob.size });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [store, cv.id, cv.name, cv.hasFile, attempt]);
  return {
    asset,
    failed,
    retry: () => {
      setFailed(false);
      setAttempt((n) => n + 1);
    },
  };
}

function formatName(type: string) {
  const extension = cvExtension(type);
  return type === pdf
    ? "PDF document"
    : type === docx
      ? "Word document (.docx)"
      : type.startsWith("image/") && extension
        ? extension.toUpperCase() + " image"
        : "Unknown format";
}

type CvView = "open" | "rename" | "remove";

function CvDetails({
  store,
  cv,
  jobs,
  close,
}: {
  store: BoardStore;
  cv: CvVersion;
  jobs: Job[];
  close: () => void;
}) {
  const [view, setView] = useState<CvView>("open");
  const titleId = useId();
  const busy = useIsMutating({ mutationKey: cvsOptions(store).queryKey }) > 0;
  const { asset, failed, retry } = useCvFile(store, cv);
  const preview = useQuery({
    queryKey: ["cv-preview", store.scope, cv.id],
    enabled: cv.hasFile,
    queryFn: ({ signal }) => cvThumbnail(store, cv.id, signal),
    staleTime: Infinity,
    gcTime: 120_000,
    retry: false,
  });
  const sentFor = jobs.filter((job) => job.cvVersionId === cv.id);
  const image = asset?.type.startsWith("image/");
  const canOpen = asset?.type === pdf || image;
  const facts: Fact[] = [
    { icon: <Calendar aria-hidden />, label: "Uploaded", value: <UploadedDate timestamp={cv.createdAt} /> },
  ];
  if (asset) {
    facts.unshift(
      { icon: <FileText aria-hidden />, label: "File name", value: asset.filename },
      { icon: <Paperclip aria-hidden />, label: "File size", value: <span className="tabular-nums">{fileSize(asset.bytes)}</span> },
    );
  }
  return (
    <SidePanel
      label={view === "rename" ? "Rename resume" : view === "remove" ? "Delete resume?" : "Resume"}
      icon={view === "rename" ? <Pen aria-hidden /> : view === "remove" ? <Bin aria-hidden /> : <FileText aria-hidden />}
      labelledBy={view === "open" ? titleId : undefined}
      busy={busy}
      close={close}
      actions={
        view === "open" && (
          <MoreMenu
            items={[
              { label: "Copy name", icon: <Copy aria-hidden />, run: () => void copyText(cv.name, "Name copied.") },
              { label: "Delete resume", icon: <Bin aria-hidden />, destructive: true, run: () => setView("remove") },
            ]}
          />
        )
      }
    >
      {view === "open" ? (
        <SidePanelBody key="open">
          <div className="grid gap-6">
            {cv.hasFile && (
              <div className="job-preview">
                {preview.data?.src ? (
                  <img src={preview.data.src} alt={"First page of " + cv.name} />
                ) : preview.data?.message || preview.isError ? (
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <FileText aria-hidden className="size-5" />
                    {preview.data?.message ?? "Preview unavailable"}
                  </span>
                ) : (
                  <LogoLoader placement="inline" label="Loading preview" />
                )}
              </div>
            )}
            <section className="grid gap-3">
              <div className="grid gap-1">
                <PanelTitle id={titleId}>{cv.name}</PanelTitle>
                <PanelDescription>
                  Uploaded <UploadedDate timestamp={cv.createdAt} />
                </PanelDescription>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {asset && (
                  <>
                    <Badge variant="secondary" size="lg">
                      {formatName(asset.type)}
                    </Badge>
                  </>
                )}
                <Badge variant={sentFor.length ? "info" : "outline"} size="lg">
                  {sentFor.length ? "Sent for " + (sentFor.length === 1 ? "1 job" : sentFor.length + " jobs") : "Not sent yet"}
                </Badge>
              </div>
            </section>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {asset && canOpen && (
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  aria-label={image ? "Open image in a new tab" : "Open PDF in a new tab"}
                >
                  <ArrowUpRight aria-hidden />
                  {image ? "Open image" : "Open PDF"}
                </a>
              )}
              {asset && (
                <a
                  href={asset.url}
                  download={asset.filename}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  aria-label={"Download " + asset.filename}
                >
                  <Download aria-hidden />
                  Download
                </a>
              )}
              <Button variant="outline" size="sm" onClick={() => setView("rename")}>
                <Pen aria-hidden />
                Rename
              </Button>
            </div>
            {!cv.hasFile ? (
              <p className="text-sm text-muted-foreground">This version has no attached file.</p>
            ) : failed ? (
              <LibraryMessage retry={retry}>Could not open this file. Check your connection and access.</LibraryMessage>
            ) : null}
            <PanelSection title="Details">
              <Facts facts={facts} />
            </PanelSection>
            <PanelSection title={sentFor.length ? `Sent for (${sentFor.length})` : "Sent for"}>
              {sentFor.length ? (
                <ul className="job-records">
                  {sentFor.map((job) => (
                    <li key={job.id} className="job-record">
                      <CompanyAvatar name={job.companyName} website={job.companyWebsite} className="size-8 rounded-lg text-xs" />
                      <span className="grid min-w-0">
                        <Link to="/jobs" search={{ selected: job.id }} className="job-record-link truncate font-medium">
                          {job.title}
                        </Link>
                        <span className="truncate text-muted-foreground">{job.companyName}</span>
                      </span>
                      <StageBadge status={job.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Choose this resume in a job's panel when you send it, and the job shows here.
                </p>
              )}
            </PanelSection>
          </div>
        </SidePanelBody>
      ) : (
        <CvEditor
          store={store}
          operation={{ kind: view, cv }}
          panel={{ cancel: () => setView("open") }}
          close={view === "remove" ? close : () => setView("open")}
        />
      )}
    </SidePanel>
  );
}

export function CvLibrary() {
  const { store } = useWorkspace();
  return <CvList key={store.scope} store={store} />;
}
function CvList({ store }: { store: BoardStore }) {
  const query = useQuery(cvsOptions(store));
  const jobs = useQuery(jobsOptions(store));
  const { selected } = resumeRoute.useSearch();
  const navigate = resumeRoute.useNavigate();
  const [uploading, setUploading] = useState(false);
  const busy = useIsMutating({ mutationKey: cvsOptions(store).queryKey }) > 0;
  const open = (id?: string) => void navigate({ search: id ? { selected: id } : {} });
  const chosen = selected ? query.data?.find((cv) => cv.id === selected) : undefined;
  const usage = new Map<string, number>();
  for (const job of jobs.data ?? [])
    if (job.cvVersionId) usage.set(job.cvVersionId, (usage.get(job.cvVersionId) ?? 0) + 1);
  return (
    <>
    <Dialog
      open={uploading}
      onOpenChange={(next) => {
        if (!next && !busy) setUploading(false);
      }}
    >
      <PageHeading
        title="Resume"
        action={
          <DialogTrigger
            id="upload-cv"
            render={<Button />}
            onClick={() => setUploading(true)}
          >
            <Upload aria-hidden /> Upload resume
          </DialogTrigger>
        }
      />
      {query.isPending ? (
        <LogoLoader label="Loading resumes" />
      ) : query.isError ? (
        <LibraryMessage retry={() => void query.refetch()}>
          Could not load your resumes.
        </LibraryMessage>
      ) : query.data.length === 0 ? (
        <div className="flex w-full items-center gap-3 rounded-xl border bg-card p-5">
          <DocumentIcon />
          <div>
            <h2 className="text-sm font-semibold">No resumes yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use Upload resume to add a PDF, image or Word document.
            </p>
          </div>
        </div>
      ) : (
        <section aria-labelledby="cv-versions" className="@container w-full min-w-0">
          <header className="mb-3 flex items-baseline gap-2">
            <h2 id="cv-versions" className="text-sm font-medium">Saved versions</h2>
            <span className="text-sm tabular-nums text-muted-foreground">{query.data.length}</span>
          </header>
          <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @5xl:grid-cols-3">
            {query.data.map((cv, index) => (
              <li key={cv.id} className="flex min-w-0 flex-col rounded-3xl border bg-card p-1.5 text-card-foreground shadow-xs">
                <div className={cn(
                  "relative flex flex-1 flex-col gap-3 overflow-hidden rounded-2xl px-4 pt-4 @xl:px-5 @xl:pt-5",
                  coverTints[index % coverTints.length],
                )}>
                  <div className="flex items-center justify-between gap-3">
                    <p className="w-fit rounded-full bg-card/90 px-3 py-1.5 text-xs font-medium tabular-nums">
                      Uploaded <UploadedDate timestamp={cv.createdAt} />
                    </p>
                    <span aria-hidden className="pointer-events-none grid size-9 shrink-0 place-items-center rounded-full bg-card/75">
                      <FileText className="size-5" />
                    </span>
                  </div>
                  <h3 className="mb-1 min-w-0 text-xl leading-tight font-semibold tracking-tight @xl:text-2xl">
                    <label
                      htmlFor={"cv-details-" + cv.id}
                      className="line-clamp-3 cursor-pointer wrap-anywhere after:absolute after:inset-0"
                    >
                      {cv.name}
                    </label>
                  </h3>
                  <CvPreview cv={cv} store={store} />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-3">
                  <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                    {cv.hasFile ? <Briefcase aria-hidden className="size-4" /> : <Paperclip aria-hidden className="size-4" />}
                    {!cv.hasFile
                      ? "No attachment"
                      : usage.get(cv.id)
                        ? "Sent for " + (usage.get(cv.id) === 1 ? "1 job" : usage.get(cv.id) + " jobs")
                        : "Not sent yet"}
                  </span>
                  <Button
                    id={"cv-details-" + cv.id}
                    aria-label={"View details for " + cv.name}
                    onClick={() => open(cv.id)}
                  >
                    Details
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {uploading && (
        <CvEditor store={store} operation={{ kind: "upload" }} close={() => setUploading(false)} />
      )}
      {selected && query.data && !chosen && (
        <output>
          This resume is no longer available.{" "}
          <Button variant="link" onClick={() => open()}>
            Dismiss
          </Button>
        </output>
      )}
    </Dialog>
      {chosen && (
        <CvDetails key={chosen.id} store={store} cv={chosen} jobs={jobs.data ?? []} close={() => open()} />
      )}
    </>
  );
}
