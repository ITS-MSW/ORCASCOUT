import { LiquidSegments } from "../devl/liquid-segments";
import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Field as FormField, FieldLabel } from "../ui/field";
import {
  directoryOptions,
  matchingEntries,
  type DirectoryEntry,
} from "../../data/directory";
import { jobsOptions } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Button } from "../ui/button";
import { Dialog, DialogTrigger } from "../ui/dialog";
import { Input } from "../ui/input";
import { PageHeading } from "./page-heading";
import { DirectoryDetails } from "./directory-details";
import { DirectoryEditor } from "./directory-editor";
import { CompanyAvatar } from "./company-avatar";
import { AccountActions } from "./account-actions";

type Selection = { kind: DirectoryEntry["kind"]; id: string };
export function DirectoryPage() {
  const { store } = useWorkspace();
  if (store.scope === "guest")
    return (
      <>
        <PageHeading title="Email DB" action={<AccountActions />} />
        <section className="panel">
          <p>Sign in to open your address book.</p>
        </section>
      </>
    );
  return <AddressBook key={store.scope} />;
}
function AddressBook() {
  const { store } = useWorkspace();
  const { data } = useSuspenseQuery(directoryOptions(store));
  const { data: jobs } = useSuspenseQuery(jobsOptions(store));
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [selection, select] = useState<Selection | null>(null);
  const [editor, setEditor] = useState<DirectoryEntry["kind"] | null>(null);
  const chosen =
    selection &&
    (selection.kind === "contact" ? data.contacts : data.companies).find(
      (c) => c.id === selection.id,
    );
  const results = matchingEntries(data, search);
  const counts = {
    All: results.companies.length + results.contacts.length,
    Companies: results.companies.length,
    Contacts: results.contacts.length,
  };
  const groups = [
    { label: "Companies", rows: results.companies },
    { label: "Contacts", rows: results.contacts },
  ].filter((group) => tab === "All" || tab === group.label);
  function add(kind: DirectoryEntry["kind"]) {
    select(null);
    setEditor(kind);
  }
  const [busy, setBusy] = useState(false);
  const hasEntries = data.companies.length + data.contacts.length > 0;
  return (
    <Dialog
      open={Boolean(editor || chosen)}
      onOpenChange={(open) => {
        if (open || busy) return;
        if (editor) setEditor(null);
        else select(null);
      }}
    >
      <PageHeading
        title="Email DB"
        action={
          <>
            <DialogTrigger
              id="add-contact"
              render={<Button />}
              onClick={() => add("contact")}
            >
              Add contact
            </DialogTrigger>
            <DialogTrigger
              id="add-company"
              render={<Button variant="outline" />}
              onClick={() => add("company")}
            >
              Add company
            </DialogTrigger>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-md">
          <FormField>
            <FieldLabel>Search directory</FieldLabel>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              type="search"
              placeholder="Search by name, company or email"
            />
          </FormField>
        </div>
        <LiquidSegments
          aria-label="Entry type"
          size="sm"
          value={tab}
          onValueChange={setTab}
          options={Object.entries(counts).map(([label, count]) => ({ value: label, label, count }))}
        />
      </div>
      {groups.every((g) => !g.rows.length) && (
        <section className="panel">
          <h2>
            {!hasEntries
              ? "Your address book is empty"
              : search
                ? "No matching entries"
                : `No ${tab.toLowerCase()}`}
          </h2>
        </section>
      )}
      {groups
        .filter((g) => g.rows.length > 0)
        .map((group) => (
          <section key={group.label} className="mb-7">
            <h2 className="mb-3 font-semibold">{group.label}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {group.rows.map((entry) => {
                const contact = entry.kind === "contact";
                const subtitle = contact
                  ? [
                      entry.position,
                      data.companies.find((c) => c.id === entry.companyId)
                        ?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : entry.emails.join(", ");
                const jobCount = jobs.filter(
                  (j) =>
                    (contact ? j.contactId : j.emailDbCompanyId) === entry.id,
                ).length;
                const contactCount =
                  !contact &&
                  data.contacts.filter((c) => c.companyId === entry.id).length;
                return (
                  <li
                    key={entry.id}
                    className="panel grid min-w-0 content-start gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {entry.kind === "company" && (
                        <CompanyAvatar name={entry.name} website={entry.website} className="size-7 rounded-lg text-xs" />
                      )}
                      <DialogTrigger
                        render={<Button variant="outline" />}
                        onClick={() => select(entry)}
                      >
                        {entry.name}
                      </DialogTrigger>
                    </div>
                    {subtitle && (
                      <span className="break-words text-sm text-muted-foreground">
                        {subtitle}
                      </span>
                    )}
                    {contact && entry.email && (
                      <span className="break-all text-sm">{entry.email}</span>
                    )}
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {contactCount !== false &&
                        `${contactCount} contact${contactCount === 1 ? "" : "s"} · `}
                      {jobCount} {jobCount === 1 ? "job" : "jobs"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      {editor && (!selection || chosen) && (
        <DirectoryEditor
          kind={editor}
          entry={chosen || undefined}
          busy={busy}
          setBusy={setBusy}
          onSaved={(id) => {
            select({ kind: editor, id });
            setEditor(null);
          }}
        />
      )}
      {chosen && !editor && (
        <DirectoryDetails
          key={chosen.kind + chosen.id}
          entry={chosen}
          busy={busy}
          setBusy={setBusy}
          directory={data}
          jobs={jobs}
          onClose={() => select(null)}
          onEdit={() => setEditor(chosen.kind)}
          onSelect={select}
        />
      )}
      {selection && !chosen && (
        <output>
          This entry is no longer available.{" "}
          <Button
            variant="link"
            onClick={() => {
              select(null);
              setEditor(null);
            }}
          >
            Dismiss
          </Button>
        </output>
      )}
    </Dialog>
  );
}
