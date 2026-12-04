import {
  ArrowUpRight,
  Download,
  FileText,
  Paperclip,
  Upload,
} from "@keyline-icons/react/duotone";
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
import type { BoardStore } from "../../data/jobs";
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
import { Button } from "../ui/button";
import { Field, FieldDescription, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import {
  Dialog,
  DialogTrigger,
  DialogHeader,
  DialogFooter,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { PageHeading } from "./page-heading";
import { CvPreview } from "./cv-preview";
import { LibraryDialog, LibraryField, LibraryMessage } from "./library-fields";

type Operation =
  { kind: "upload" } | { kind: "rename" | "remove" | "open"; cv: CvVersion };

const uploadDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const coverTints = [
  "bg-chart-1/18 dark:bg-chart-1/22",
  "bg-success/18 dark:bg-success/22",
  "bg-accent",
  "bg-info/16 dark:bg-info/22",
  "bg-destructive/12 dark:bg-destructive/18",
  "bg-muted",
];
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
}: {
  store: BoardStore;
  operation: Operation;
  close: () => void;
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
        remove ? "CV deleted." : rename ? "CV renamed." : "CV uploaded.",
      );
      await cache.invalidateQueries({ queryKey: cvsOptions(store).queryKey });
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
      title={
        remove
          ? "Delete CV version?"
          : rename
            ? "Rename CV version"
            : "Upload CV"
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
              <FieldLabel htmlFor={fileInputId}>CV file</FieldLabel>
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

function CvDetails({
  store,
  cv,
  edit,
}: {
  store: BoardStore;
  cv: CvVersion;
  edit: (kind: "rename" | "remove") => void;
}) {
  const popup = useRef<HTMLDivElement>(null);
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
  const extension = asset && cvExtension(asset.type);
  const image = asset?.type.startsWith("image/");
  const canOpen = asset?.type === pdf || image;
  return (
    <DialogPopup ref={popup} initialFocus={popup}>
      <DialogHeader>
        <div className="flex min-w-0 items-start gap-3 pe-6">
          <DocumentIcon />
          <div className="min-w-0 space-y-1.5">
            <DialogTitle>
              <span className="block max-h-[24dvh] overflow-y-auto wrap-anywhere leading-snug">
                {cv.name}
              </span>
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              Uploaded <UploadedDate timestamp={cv.createdAt} />
            </p>
          </div>
        </div>
      </DialogHeader>
      <DialogPanel>
        {!cv.hasFile ? (
          <p className="text-sm text-muted-foreground">
            This version has no attached file.
          </p>
        ) : asset ? (
          <div className="grid gap-4">
            <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted/60 p-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">File type</dt>
                <dd className="mt-1 font-medium">
                  {asset.type === pdf
                    ? "PDF document"
                    : asset.type === docx
                      ? "Word document (.docx)"
                      : image && extension ? extension.toUpperCase() + " image" : "Unknown format"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">File size</dt>
                <dd className="mt-1 font-medium tabular-nums">
                  {fileSize(asset.bytes)}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2">
              {canOpen && (
                <Button
                  render={
                    <a
                      href={asset.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={asset.type === pdf ? "Open PDF in a new tab" : "Open image in a new tab"}
                    />
                  }
                >
                  {asset.type === pdf ? "Open PDF" : "Open image"} <ArrowUpRight aria-hidden />
                </Button>
              )}
              <Button
                variant={canOpen ? "outline" : "default"}
                render={
                  <a
                    href={asset.url}
                    download={asset.filename}
                    aria-label={"Download " + asset.filename}
                  />
                }
              >
                <Download aria-hidden />
                {asset.type === pdf
                  ? "Download PDF"
                  : asset.type === docx
                    ? "Download Word document"
                    : image ? "Download image" : "Download file"}
              </Button>
            </div>
          </div>
        ) : failed ? (
          <LibraryMessage
            retry={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          >
            Could not open this file. Check your connection and access.
          </LibraryMessage>
        ) : (
          <output>Preparing file…</output>
        )}
      </DialogPanel>
      <DialogFooter>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => edit("rename")}>
            Rename version
          </Button>
          <Button size="sm" variant="ghost" onClick={() => edit("remove")}>
            Delete version
          </Button>
        </div>
      </DialogFooter>
    </DialogPopup>
  );
}

export function CvLibrary() {
  const { store } = useWorkspace();
  return <CvList key={store.scope} store={store} />;
}
function CvList({ store }: { store: BoardStore }) {
  const query = useQuery(cvsOptions(store));
  const [operation, setOperation] = useState<Operation>();
  const busy = useIsMutating({ mutationKey: cvsOptions(store).queryKey }) > 0;
  return (
    <Dialog
      open={Boolean(operation)}
      onOpenChange={(open) => {
        if (!open && !busy) setOperation(undefined);
      }}
    >
      <PageHeading
        title="CVs"
        action={
          <DialogTrigger
            id="upload-cv"
            render={<Button />}
            onClick={() => setOperation({ kind: "upload" })}
          >
            <Upload aria-hidden /> Upload CV
          </DialogTrigger>
        }
      />
      {query.isPending ? (
        <LibraryMessage>Loading CVs…</LibraryMessage>
      ) : query.isError ? (
        <LibraryMessage retry={() => void query.refetch()}>
          Could not load your CVs.
        </LibraryMessage>
      ) : query.data.length === 0 ? (
        <div className="flex w-full items-center gap-3 rounded-xl border bg-card p-5">
          <DocumentIcon />
          <div>
            <h2 className="text-sm font-semibold">No CVs yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use Upload CV to add a PDF, image or Word document.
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
                    {cv.hasFile && <Paperclip aria-hidden className="size-4" />}
                    {cv.hasFile ? "File attached" : "No attachment"}
                  </span>
                  <DialogTrigger
                    id={"cv-details-" + cv.id}
                    render={<Button />}
                    aria-label={"View details for " + cv.name}
                    onClick={() => setOperation({ kind: "open", cv })}
                  >
                    Details
                  </DialogTrigger>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {operation &&
        (operation.kind === "open" ? (
          <CvDetails
            store={store}
            cv={operation.cv}
            edit={(kind) => setOperation({ kind, cv: operation.cv })}
          />
        ) : (
          <CvEditor
            store={store}
            operation={operation}
            close={() => setOperation(undefined)}
          />
        ))}
    </Dialog>
  );
}
