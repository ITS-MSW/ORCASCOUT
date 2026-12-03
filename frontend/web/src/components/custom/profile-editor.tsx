import { useId, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Label, TextField } from "react-aria-components";
import type { BoardStore } from "../../data/jobs";
import { profileOptions, saveProfile, type ProfileFields } from "../../data/profile";
import { useWorkspace } from "../../lib/workspace";
import { Input } from "../ui/input";
import { SelectItem } from "../ui/select";
import { PickerField } from "./picker-field";
import { Button } from "../ui/button";
import { LibraryField, LibraryMessage } from "./library-fields";
import { PageHeading } from "./page-heading";

function ProfileForm({ initial, store }: { initial: ProfileFields; store: BoardStore }) {
  const formId = useId();
  const [draft, setDraft] = useState(initial);
  const [skill, setSkill] = useState("");
  const [message, setMessage] = useState("");
  const cache = useQueryClient();
  const zones = [...new Set(["UTC", initial.timezone, ...Intl.supportedValuesOf("timeZone")])];
  function update<K extends keyof ProfileFields>(key: K, value: ProfileFields[K]) {
    setDraft((previous) => ({ ...previous, [key]: value })); setMessage("");
  }
  function withSkill() {
    const value = skill.trim();
    return value && !draft.skills.some((item) => item.toLowerCase() === value.toLowerCase()) ? [...draft.skills, value] : draft.skills;
  }
  function addSkill() { update("skills", withSkill()); setSkill(""); }
  const mutation = useMutation({
    mutationFn: (fields: ProfileFields) => saveProfile(store, fields),
    onSuccess: (_, fields) => {
      cache.setQueryData(profileOptions(store).queryKey, fields);
      setDraft(fields); setSkill(""); setMessage("Profile saved.");
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.title.trim()) { setMessage("Enter a job title."); return; }
    mutation.mutate({ ...draft, title: draft.title.trim(), skills: withSkill() });
  }
  return <>
    <PageHeading title="Profile" action={<Button type="submit" form={formId} isDisabled={mutation.isPending}>
      {mutation.isPending ? "Saving…" : "Save profile"}
    </Button>} />
    <form id={formId} onSubmit={submit} className="panel max-w-2xl">
    <fieldset className="grid min-w-0 gap-5" disabled={mutation.isPending}>
      <LibraryField label="Job title" placeholder="Product designer" required value={draft.title} onChange={(v) => update("title", v)} />
      <div className="grid gap-2">
        <TextField value={skill} onChange={setSkill}>
          <Label className="text-sm font-medium">Skills</Label>
          <div className="mt-1 flex gap-2"><Input placeholder="Add a skill, such as project management" onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); addSkill(); }
          }} /><Button type="button" variant="outline" onPress={addSkill} isDisabled={!skill.trim()}>Add skill</Button></div>
        </TextField>
        {draft.skills.length > 0 && <ul className="flex flex-wrap gap-2">{draft.skills.map((value) => <li key={value}>
          <Button type="button" variant="secondary" size="sm" aria-label={"Remove skill " + value}
            onPress={() => update("skills", draft.skills.filter((item) => item !== value))}>{value} <span aria-hidden="true">×</span></Button>
        </li>)}</ul>}
      </div>
      <PickerField label="Timezone" placeholder="Choose a timezone" isDisabled={mutation.isPending}
        value={draft.timezone || null} onChange={(value) => { if (typeof value === "string") update("timezone", value); }}>
        {zones.filter(Boolean).map((value) => <SelectItem key={value} id={value}>{value.replaceAll("_", " ")}</SelectItem>)}
      </PickerField>
      <LibraryField multiline label="Default email signature" placeholder={"Best regards,\nAlex Morgan"} value={draft.defaultSignature}
        onChange={(v) => update("defaultSignature", v)} />
      {mutation.isError ? <p role="alert">Could not save your profile. Try again.</p> : <output>{message}</output>}
    </fieldset>
    </form>
  </>;
}

export function ProfileEditor() {
  const { store } = useWorkspace();
  const query = useQuery(profileOptions(store));
  if (query.isPending || query.isError) return <><PageHeading title="Profile" />
    {query.isPending ? <LibraryMessage>Loading your profile…</LibraryMessage> :
      <LibraryMessage retry={() => void query.refetch()}>Could not load your profile.</LibraryMessage>}</>;
  return <ProfileForm key={store.scope} initial={query.data} store={store} />;
}
