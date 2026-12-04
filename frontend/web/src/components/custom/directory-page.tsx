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
import { DirectoryCard } from "./directory-card";
import { AccountActions } from "./account-actions";

function countLinks(ids: (string | undefined)[]) {
  const counts = new Map<string, number>();
  for (const id of ids) {
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}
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
  const companyNames = new Map(data.companies.map((company) => [company.id, company.name]));
  const contactsByCompany = countLinks(data.contacts.map((contact) => contact.companyId));
  const jobsByCompany = countLinks(jobs.map((job) => job.emailDbCompanyId));
  const jobsByContact = countLinks(jobs.map((job) => job.contactId));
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
              aria-label="Add contact"
              render={<Button size="sm" />}
              onClick={() => add("contact")}
            >
              <span className="sm:hidden">+ Contact</span>
              <span className="hidden sm:inline">Add contact</span>
            </DialogTrigger>
            <DialogTrigger
              id="add-company"
              aria-label="Add company"
              render={<Button size="sm" variant="outline" />}
              onClick={() => add("company")}
            >
              <span className="sm:hidden">+ Company</span>
              <span className="hidden sm:inline">Add company</span>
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
          <section key={group.label} className="@container mb-7 w-full min-w-0">
            <header className="mb-3 flex items-baseline gap-2">
              <h2 className="font-semibold">{group.label}</h2>
              <span className="text-sm tabular-nums text-muted-foreground">{group.rows.length}</span>
            </header>
            <ul className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @5xl:grid-cols-3">
              {group.rows.map((entry) => (
                <DirectoryCard
                  key={entry.id}
                  entry={entry}
                  employer={entry.kind === "contact" && entry.companyId ? companyNames.get(entry.companyId) : undefined}
                  contactCount={contactsByCompany.get(entry.id) ?? 0}
                  jobCount={(entry.kind === "company" ? jobsByCompany : jobsByContact).get(entry.id) ?? 0}
                  search={search}
                  select={select}
                />
              ))}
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
