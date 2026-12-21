import { toast } from "sonner";
import { useState } from "react";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { Field as FormField, FieldLabel } from "../ui/field";
import {
  matchesTemplate,
  templatesOptions,
  type Template,
} from "../../data/templates";
import { useWorkspace } from "../../lib/workspace";
import type { BoardStore } from "../../data/jobs";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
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
import { LibraryMessage } from "./library-fields";
import { TemplateEditor } from "./template-editor";
import { TemplateCard } from "./template-card";
import { PageHeading } from "./page-heading";
import { LogoLoader } from "../animations/logo-loader";

type Selection =
  { kind: "create" } | { kind: "detail" | "edit" | "remove"; id: string };

function TemplateDetails({
  row,
  edit,
  remove,
}: {
  row: Template;
  edit: () => void;
  remove: () => void;
}) {
  async function copy(value: string, copied: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(copied);
    } catch {
      toast.error(
        "Clipboard unavailable. Select the text and copy it manually.",
      );
    }
  }
  return (
    <DialogPopup>
      <DialogHeader>
        <DialogTitle><span className="wrap-anywhere">{row.title}</span></DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-4">
          {row.subject && (
            <section className="grid gap-2">
              <h3 className="text-sm font-medium">Subject</h3>
              <p className="select-text wrap-anywhere">{row.subject}</p>
              <div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copy(row.subject ?? "", "Subject copied.")
                  }
                >
                  Copy subject
                </Button>
              </div>
            </section>
          )}
          <section className="grid gap-2">
            <h3 className="text-sm font-medium">Message</h3>
            <p className="select-text whitespace-pre-wrap wrap-anywhere">
              {row.body}
            </p>
            <div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void copy(row.body, "Message copied.")}
              >
                Copy message
              </Button>
            </div>
          </section>
          {row.tags.length > 0 && (
            <p className="text-sm text-muted-foreground wrap-anywhere">
              {row.tags.join(" · ")}
            </p>
          )}
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button
          onClick={() =>
            void copy(
              row.subject ? row.subject + "\n\n" + row.body : row.body,
              "Template copied.",
            )
          }
        >
          Copy all
        </Button>
        <Button variant="outline" onClick={edit}>
          Edit template
        </Button>
        <Button variant="ghost" onClick={remove}>
          Delete
        </Button>
      </DialogFooter>
    </DialogPopup>
  );
}

export function TemplateLibrary() {
  const { store } = useWorkspace();
  return <TemplateList key={store.scope} store={store} />;
}

function TemplateList({ store }: { store: BoardStore }) {
  const query = useQuery(templatesOptions(store));
  const [search, setSearch] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [selection, setSelection] = useState<Selection>();
  const rows = query.data ?? [];
  const available = [
    ...new Set([...rows.flatMap((row) => row.tags), ...tags]),
  ].sort();
  const visible = rows.filter((row) => matchesTemplate(row, search, tags));
  const selected =
    selection && "id" in selection
      ? rows.find((row) => row.id === selection.id)
      : undefined;
  const busy =
    useIsMutating({ mutationKey: templatesOptions(store).queryKey }) > 0;
  const close = () => setSelection(undefined);
  return (
    <Dialog
      open={Boolean(selection && (selection.kind === "create" || selected))}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <PageHeading
        title="Templates"
        action={
          <DialogTrigger
            id="new-template"
            render={<Button />}
            onClick={() => setSelection({ kind: "create" })}
          >
            New template
          </DialogTrigger>
        }
      />
      {query.isPending ? (
        <LogoLoader label="Loading templates" />
      ) : query.isError ? (
        <LibraryMessage retry={() => void query.refetch()}>
          Could not load your templates.
        </LibraryMessage>
      ) : rows.length === 0 ? (
        <LibraryMessage>
          Create your first reusable email template.
        </LibraryMessage>
      ) : (
        <div className="grid gap-4">
          <section aria-label="Filter templates" className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <div className="w-full max-w-md sm:w-80">
              <FormField>
                <FieldLabel>Search templates</FieldLabel>
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  type="search"
                  placeholder="Search title, subject or message"
                />
              </FormField>
            </div>
            {available.length > 0 && (
              <fieldset className="flex min-w-0 flex-wrap gap-2">
                <legend className="mb-2 text-sm font-medium">Tags</legend>
                {available.map((tag, index) => (
                  <div key={tag} className="flex min-w-0 items-center gap-2 text-sm">
                    <Checkbox
                      id={"template-tag-" + index}
                      aria-label={tag}
                      checked={tags.includes(tag)}
                      onCheckedChange={(checked) =>
                        setTags(
                          checked
                            ? [...tags, tag]
                            : tags.filter((t) => t !== tag),
                        )
                      }
                    />
                    <label className="wrap-anywhere" htmlFor={"template-tag-" + index}>{tag}</label>
                  </div>
                ))}
              </fieldset>
            )}
            {(search || tags.length > 0) && (
              <div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                    setTags([]);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </section>
          {!visible.length ? (
            <LibraryMessage>No templates match these filters.</LibraryMessage>
          ) : (
            <ul aria-label="Saved templates" className="@container grid min-w-0 grid-cols-1 gap-3">
              {visible.map((row) => (
                <TemplateCard key={row.id} row={row} open={() => setSelection({ kind: "detail", id: row.id })} />
              ))}
            </ul>
          )}
        </div>
      )}
      {selection?.kind === "create" && (
        <TemplateEditor store={store} close={close} />
      )}
      {selected && selection?.kind === "detail" && (
        <TemplateDetails
          row={selected}
          edit={() => setSelection({ kind: "edit", id: selected.id })}
          remove={() => setSelection({ kind: "remove", id: selected.id })}
        />
      )}
      {selected &&
        (selection?.kind === "edit" || selection?.kind === "remove") && (
          <TemplateEditor
            store={store}
            template={selected}
            remove={selection.kind === "remove"}
            close={close}
          />
        )}
    </Dialog>
  );
}
