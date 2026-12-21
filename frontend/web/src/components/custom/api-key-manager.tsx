import { useId, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import {
  accessScopes,
  agentEndpoints,
  apiKeysOptions,
  createApiKey,
  keyAccess,
  revokeApiKey,
  setApiKeyScopes,
  type ApiKey,
  type ApiKeyAccess,
} from "../../data/api-keys";
import type { BoardStore } from "../../data/jobs";
import { useWorkspace } from "../../lib/workspace";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { LibraryDialog, LibraryField, LibraryMessage } from "./library-fields";
import { PageHeading } from "./page-heading";
import { SettingsNavigation } from "./settings-navigation";
import { LogoLoader } from "../animations/logo-loader";

type Selection = { kind: "create" } | { kind: "edit"; key: ApiKey } | { kind: "revoke"; key: ApiKey };

const scopeLabels: Record<string, string> = {
  "jobs:write": "Add and update jobs",
  "jobs:read": "Read jobs",
  "resumes:read": "Read resumes",
  "resumes:write": "Add and rename resumes",
  "templates:read": "Read templates",
  "templates:write": "Add and edit templates",
};

const accessChoices: { name: keyof ApiKeyAccess; label: string }[] = [
  { name: "readJobs", label: "Read your saved jobs" },
  { name: "resumes", label: "Read and add resumes" },
  { name: "templates", label: "Read and add templates" },
];

function AccessFields({ access, change }: { access: ApiKeyAccess; change: (access: ApiKeyAccess) => void }) {
  const id = useId();
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-3 text-sm font-medium">Permissions</legend>
      <p className="text-sm text-muted-foreground">Every key can add jobs and update them.</p>
      {accessChoices.map(({ name, label }) => (
        <div key={name} className="flex items-center gap-2 text-sm">
          <Checkbox
            id={id + name}
            checked={access[name]}
            onCheckedChange={(checked) => change({ ...access, [name]: checked === true })}
          />
          <label htmlFor={id + name}>{label}</label>
        </div>
      ))}
    </fieldset>
  );
}
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

async function copy(value: string, copied: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(copied);
  } catch {
    toast.error("Clipboard unavailable. Select the text and copy it manually.");
  }
}

const failure = (cause: unknown, fallback: string) =>
  cause instanceof ConvexError && typeof cause.data === "string"
    ? cause.data
    : cause instanceof Error && cause.message === "Name the key."
      ? cause.message
      : fallback;

function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="flex min-w-0 gap-2">
        <Input id={id} readOnly value={value} onFocus={(event) => event.target.select()} />
        <Button variant="outline" onClick={() => void copy(value, label + " copied.")}>
          Copy
        </Button>
      </div>
    </div>
  );
}

function KeyRow({ row, edit, revoke }: { row: ApiKey; edit: () => void; revoke: () => void }) {
  return (
    <li className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="grid min-w-0 gap-1">
        <p className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-medium wrap-anywhere">{row.name}</span>
          <code className="text-sm text-muted-foreground">{row.start}…</code>
        </p>
        <p className="flex flex-wrap gap-1.5">
          {row.scopes.map((scope) => (
            <Badge key={scope} variant="secondary">
              {scopeLabels[scope] ?? scope}
            </Badge>
          ))}
        </p>
        <p className="text-sm text-muted-foreground">
          Created {dateTime.format(row.createdAt)} ·{" "}
          {row.lastUsedAt ? "Last used " + dateTime.format(row.lastUsedAt) : "Never used"}
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={edit}>
          Edit permissions
        </Button>
        <Button size="sm" variant="destructive-outline" onClick={revoke}>
          Revoke
        </Button>
      </div>
    </li>
  );
}

function CreateKey({ store, close }: { store: BoardStore; close: () => void }) {
  const [name, setName] = useState("");
  const [access, setAccess] = useState<ApiKeyAccess>({ readJobs: true, resumes: true, templates: true });
  const [secret, setSecret] = useState<string>();
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => createApiKey(store, name, accessScopes(access)),
    onSuccess: (key) => {
      setSecret(key);
      void cache.invalidateQueries({ queryKey: apiKeysOptions(store).queryKey });
    },
  });
  if (secret)
    return (
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>Copy your new key</DialogTitle>
          <DialogDescription>Mitos shows this key only once. Store it where your agent keeps secrets.</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <CopyField label="API key" value={secret} />
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button />} onClick={close}>
            Done
          </DialogClose>
        </DialogFooter>
      </DialogPopup>
    );
  return (
    <LibraryDialog
      title="Create API key"
      action="Create key"
      busy={mutation.isPending}
      error={mutation.error ? failure(mutation.error, "Could not create the key. Try again.") : undefined}
      submit={() => mutation.mutate()}
    >
      <LibraryField label="Name" value={name} onChange={setName} placeholder="Grok bot" required />
      <AccessFields access={access} change={setAccess} />
    </LibraryDialog>
  );
}

function EditKey({ store, row, close }: { store: BoardStore; row: ApiKey; close: () => void }) {
  const [access, setAccess] = useState(() => keyAccess(row.scopes));
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => setApiKeyScopes(store, row.id, accessScopes(access)),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: apiKeysOptions(store).queryKey });
      toast.success("Permissions saved");
      close();
    },
  });
  return (
    <LibraryDialog
      title={`Permissions for ${row.name}`}
      action="Save permissions"
      busy={mutation.isPending}
      error={mutation.error ? failure(mutation.error, "Could not save the permissions. Try again.") : undefined}
      submit={() => mutation.mutate()}
    >
      <AccessFields access={access} change={setAccess} />
      <p className="text-sm text-muted-foreground">Agents keep the same key. The change applies to their next request.</p>
    </LibraryDialog>
  );
}

function RevokeKey({ store, row, close }: { store: BoardStore; row: ApiKey; close: () => void }) {
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => revokeApiKey(store, row.id),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: apiKeysOptions(store).queryKey });
      toast.success("Key revoked");
      close();
    },
  });
  return (
    <LibraryDialog
      title={`Revoke ${row.name}?`}
      action="Revoke key"
      destructive
      busy={mutation.isPending}
      error={mutation.error ? failure(mutation.error, "Could not revoke the key. Try again.") : undefined}
      submit={() => mutation.mutate()}
    >
      <p className="text-sm">Agents that use this key stop working right away.</p>
    </LibraryDialog>
  );
}

function KeyList({ store }: { store: BoardStore }) {
  const query = useQuery(apiKeysOptions(store));
  const [selection, setSelection] = useState<Selection>();
  const endpoints = agentEndpoints();
  const close = () => setSelection(undefined);
  return (
    <Dialog open={Boolean(selection)} onOpenChange={(open) => !open && close()}>
      <PageHeading
        title="API keys"
        action={<Button onClick={() => setSelection({ kind: "create" })}>Create key</Button>}
      />
      <SettingsNavigation />
      <div className="grid max-w-3xl min-w-0 gap-10">
        <section className="grid min-w-0 gap-4" aria-labelledby="agent-endpoints">
          <h2 id="agent-endpoints" className="text-sm font-medium">
            Endpoints
          </h2>
          <CopyField label="MCP server" value={endpoints.mcp} />
          {endpoints.http && <CopyField label="HTTP API" value={endpoints.http} />}
          <p className="text-sm text-muted-foreground">
            Send a key as <code>Authorization: Bearer mitos_…</code>
          </p>
        </section>
        <section className="grid min-w-0 gap-4" aria-labelledby="agent-keys">
          <h2 id="agent-keys" className="text-sm font-medium">
            Keys
          </h2>
          {query.isPending ? (
            <LogoLoader label="Loading your keys" />
          ) : query.isError ? (
            <LibraryMessage retry={() => void query.refetch()}>Could not load your keys.</LibraryMessage>
          ) : !query.data.length ? (
            <LibraryMessage>No keys yet.</LibraryMessage>
          ) : (
            <ul aria-label="API keys" className="grid min-w-0 gap-3">
              {query.data.map((row) => (
                <KeyRow
                  key={row.id}
                  row={row}
                  edit={() => setSelection({ kind: "edit", key: row })}
                  revoke={() => setSelection({ kind: "revoke", key: row })}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
      {selection?.kind === "create" && <CreateKey store={store} close={close} />}
      {selection?.kind === "edit" && <EditKey store={store} row={selection.key} close={close} />}
      {selection?.kind === "revoke" && <RevokeKey store={store} row={selection.key} close={close} />}
    </Dialog>
  );
}

export function ApiKeyManager() {
  const { store } = useWorkspace();
  return <KeyList key={store.scope} store={store} />;
}
