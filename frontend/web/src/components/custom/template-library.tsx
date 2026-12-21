import { useId, useState } from "react";
import { Bin, Copy, Mail, Pen, Tag, AlignLeft } from "@keyline-icons/react/duotone";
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
import { Badge } from "../ui/badge";
import { Dialog, DialogTrigger } from "../ui/dialog";
import { LibraryMessage } from "./library-fields";
import { TemplateEditor } from "./template-editor";
import { MessagePreview, TemplateCard } from "./template-card";
import {
  Facts,
  MoreMenu,
  PanelDescription,
  PanelSection,
  PanelTitle,
  SidePanel,
  SidePanelBody,
  copyText,
} from "./side-panel";
import { PageHeading } from "./page-heading";
import { LogoLoader } from "../animations/logo-loader";

type Selection = { kind: "create" } | { kind: "detail"; id: string };

type PanelView = "details" | "edit" | "remove";

function TemplateDetails({
  store,
  row,
  close,
}: {
  store: BoardStore;
  row: Template;
  close: () => void;
}) {
  const [view, setView] = useState<PanelView>("details");
  const titleId = useId();
  const busy = useIsMutating({ mutationKey: templatesOptions(store).queryKey }) > 0;
  const whole = row.subject ? row.subject + "\n\n" + row.body : row.body;
  const placeholders = [...new Set(row.body.concat(" ", row.subject ?? "").match(/\{\{[\w .-]+\}\}|\[[\w .-]+\]/gu) ?? [])];
  return (
    <SidePanel
      label={view === "edit" ? "Edit template" : view === "remove" ? "Delete template?" : "Template"}
      icon={view === "edit" ? <Pen aria-hidden /> : view === "remove" ? <Bin aria-hidden /> : <Mail aria-hidden />}
      labelledBy={view === "details" ? titleId : undefined}
      busy={busy}
      close={close}
      actions={
        view === "details" && (
          <MoreMenu
            items={[
              ...(row.subject
                ? [{ label: "Copy subject", icon: <Copy aria-hidden />, run: () => void copyText(row.subject ?? "", "Subject copied.") }]
                : []),
              { label: "Copy message", icon: <Copy aria-hidden />, run: () => void copyText(row.body, "Message copied.") },
              { label: "Delete template", icon: <Bin aria-hidden />, destructive: true, run: () => setView("remove") },
            ]}
          />
        )
      }
    >
      {view === "details" ? (
        <SidePanelBody key="details">
          <div className="grid gap-6">
            <section className="grid gap-3">
              <span aria-hidden className="grid size-14 place-items-center rounded-2xl border bg-card text-muted-foreground">
                <Mail className="size-6" />
              </span>
              <div className="grid gap-1">
                <PanelTitle id={titleId}>{row.title}</PanelTitle>
                {row.subject && <PanelDescription>{row.subject}</PanelDescription>}
              </div>
              {row.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {row.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" size="lg">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </section>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button variant="outline" size="sm" onClick={() => void copyText(whole, "Template copied.")}>
                <Copy aria-hidden />
                Copy all
              </Button>
              {row.subject && (
                <Button variant="outline" size="sm" onClick={() => void copyText(row.subject ?? "", "Subject copied.")}>
                  <Copy aria-hidden />
                  Copy subject
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => void copyText(row.body, "Message copied.")}>
                <Copy aria-hidden />
                Copy message
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView("edit")}>
                <Pen aria-hidden />
                Edit
              </Button>
            </div>
            {row.subject && (
              <PanelSection title="Subject">
                <p className="job-message">
                  <MessagePreview text={row.subject} />
                </p>
              </PanelSection>
            )}
            <PanelSection title="Message">
              <p className="job-message">
                <MessagePreview text={row.body} />
              </p>
            </PanelSection>
            {placeholders.length > 0 && (
              <PanelSection title="Fill in before sending">
                <div className="flex flex-wrap gap-1.5">
                  {placeholders.map((part) => (
                    <Badge key={part} variant="outline" size="lg">
                      {part}
                    </Badge>
                  ))}
                </div>
              </PanelSection>
            )}
            <PanelSection title="Details">
              <Facts
                facts={[
                  { icon: <Tag aria-hidden />, label: "Placeholders", value: placeholders.length || "None" },
                  { icon: <AlignLeft aria-hidden />, label: "Length", value: `${row.body.trim().split(/\s+/u).filter(Boolean).length} words` },
                ]}
              />
            </PanelSection>
          </div>
        </SidePanelBody>
      ) : (
        <TemplateEditor
          store={store}
          template={row}
          remove={view === "remove"}
          panel={{ cancel: () => setView("details") }}
          close={view === "remove" ? close : () => setView("details")}
        />
      )}
    </SidePanel>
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
    <>
    <Dialog
      open={selection?.kind === "create"}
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
    </Dialog>
      {selected && (
        <TemplateDetails key={selected.id} store={store} row={selected} close={close} />
      )}
    </>
  );
}
