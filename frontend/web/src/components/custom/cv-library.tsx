import { toast } from "sonner";
import { useEffect, useId, useRef, useState } from "react";
import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { Id } from "@orcascout/backend/dataModel";
import type { BoardStore } from "../../data/jobs";
import {
  cvsOptions,
  fileType,
  pdf,
  docx,
  readCvFile,
  removeCv,
  renameCv,
  uploadCv,
} from "../../data/cvs";
import type { CvVersion } from "../../data/cv-files";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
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
import { LibraryDialog, LibraryField, LibraryMessage } from "./library-fields";

type Operation =
  { kind: "upload" } | { kind: "rename" | "remove" | "open"; cv: CvVersion };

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
      if (!name.trim()) setName(value.name.replace(/\.(pdf|docx)$/i, ""));
    } catch (error) {
      setInputError(
        error instanceof Error ? error.message : "Choose a PDF or DOCX file.",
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
          setInputError("Choose a PDF or DOCX file up to 10 MiB.");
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
        <p>Delete “{cv?.name}” and its file? This cannot be undone.</p>
      ) : (
        <>
          {!rename && (
            <div className="grid gap-2 text-sm">
              <label htmlFor={fileInputId}>
                CV file · PDF or DOCX, up to 10 MiB
              </label>
              <Input
                id={fileInputId}
                type="file"
                accept=".pdf,.docx"
                required
                onChange={(e) => selectFile(e.target.files?.[0])}
              />
            </div>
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
  const [asset, setAsset] = useState<{
    url: string;
    type: string;
    filename: string;
  }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!cv.hasFile) return;
    const controller = new AbortController();
    let url: string | undefined;
    readCvFile(store, cv.id, controller.signal)
      .then(async (blob) => {
        const header = await blob.slice(0, 5).text();
        if (controller.signal.aborted) return;
        const type =
          header === "%PDF-"
            ? pdf
            : blob.type === docx
              ? docx
              : "application/octet-stream";
        url = URL.createObjectURL(blob.slice(0, blob.size, type));
        const extension = type === pdf ? ".pdf" : type === docx ? ".docx" : "";
        const filename = cv.name.toLowerCase().endsWith(extension)
          ? cv.name
          : cv.name + extension;
        setAsset({ url, type, filename });
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [store, cv.id, cv.name, cv.hasFile, attempt]);
  return (
    <DialogPopup>
      <DialogHeader>
        <DialogTitle>{cv.name}</DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-4">
          {!cv.hasFile ? (
            <p>This version has no attached file.</p>
          ) : asset ? (
            <div className="flex flex-wrap gap-4 text-sm text-primary">
              {asset.type === pdf && (
                <a
                  href={asset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Open PDF
                </a>
              )}
              <a
                href={asset.url}
                download={asset.filename}
                className="underline"
              >
                Download file
              </a>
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
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={() => edit("rename")}>
          Rename version
        </Button>
        <Button variant="destructive" onClick={() => edit("remove")}>
          Delete version
        </Button>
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
            Upload CV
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
        <LibraryMessage>
          Upload your first CV as a PDF or Word document.
        </LibraryMessage>
      ) : (
        <ul className="grid gap-3">
          {query.data.map((cv) => (
            <li
              key={cv.id}
              className="panel flex min-w-0 flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <h2>
                  <DialogTrigger
                    render={<Button variant="link" />}
                    aria-label={"Open " + cv.name}
                    onClick={() => setOperation({ kind: "open", cv })}
                  >
                    {cv.name}
                  </DialogTrigger>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {new Date(cv.createdAt).toLocaleDateString(undefined, {
                    dateStyle: "medium",
                  })}
                </p>
              </div>
            </li>
          ))}
        </ul>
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
