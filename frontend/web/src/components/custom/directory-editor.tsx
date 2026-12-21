import { toast } from "sonner";
import { parseCompanyWebsite } from "@orcascout/backend/company-website";
import {
  useState,
  useId,
  type FormEvent,
  type HTMLInputTypeAttribute,
} from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Field as FormField, FieldLabel } from "../ui/field";
import {
  directoryOptions,
  saveCompany,
  saveContact,
  type DirectoryEntry,
} from "../../data/directory";
import { useWorkspace } from "../../lib/workspace";
import {
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SelectItem } from "../ui/select";
import { PickerField } from "./picker-field";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { SidePanelBody, SidePanelFooter } from "./side-panel";

function Field({
  name,
  label,
  placeholder,
  value,
  type = "text",
  required = false,
  multiple = false,
}: {
  name: string;
  label: string;
  placeholder: string;
  value?: string;
  type?: HTMLInputTypeAttribute;
  required?: boolean;
  multiple?: boolean;
}) {
  return (
    <FormField>
      <FieldLabel>{label}</FieldLabel>
      <Input
        name={name}
        defaultValue={value ?? ""}
        type={type}
        required={required}
        multiple={multiple}
        placeholder={placeholder}
      />
    </FormField>
  );
}

export function safeProfileUrl(value: string) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

export function DirectoryEditor({
  kind,
  entry,
  onSaved,
  busy,
  setBusy,
  panel,
}: {
  kind: DirectoryEntry["kind"];
  entry?: DirectoryEntry;
  onSaved: (id: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  /** Edit inside a details panel, whose bar names the form, instead of a dialog. */
  panel?: { cancel: () => void };
}) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const { data } = useSuspenseQuery(directoryOptions(store));
  const company = entry?.kind === "company" ? entry : undefined;
  const contact = entry?.kind === "contact" ? entry : undefined;
  const [error, setError] = useState("");
  const formId = useId();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const text = (key: string) => String(fields.get(key) ?? "").trim();
    const list = (key: string) => [
      ...new Set(
        text(key)
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      ),
    ];
    const name = text("name");
    if (!name) {
      setError("Enter a name.");
      return;
    }
    const profiles =
      kind === "company" ? list("profiles") : [text("profile")].filter(Boolean);
    if (profiles.some((url) => !safeProfileUrl(url))) {
      setError("Enter a full http or https profile URL.");
      return;
    }
    const emails = list("emails");
    const website = text("website");
    if (kind === "company" && website && !parseCompanyWebsite(website)) {
      setError("Enter a company domain or a full HTTP or HTTPS website.");
      return;
    }
    if (kind === "company" && !emails.length) {
      setError("Enter at least one company email address.");
      return;
    }
    const common = { name, tags: list("tags"), notes: text("notes") };
    setBusy(true);
    setError("");
    try {
      if (
        entry &&
        !(entry.kind === "company" ? data.companies : data.contacts).some(
          (row) => row.id === entry.id,
        )
      ) {
        setError("This entry is no longer available.");
        return;
      }
      const id =
        kind === "company"
          ? await saveCompany(
              store,
              { ...common, website, emails, linkedInProfiles: profiles },
              entry?.id,
            )
          : await saveContact(
              store,
              {
                ...common,
                email: text("email"),
                linkedIn: text("profile"),
                phone: text("phone"),
                position: text("position"),
                companyId: text("company") || undefined,
              },
              entry?.id,
            );
      await cache.invalidateQueries({
        queryKey: directoryOptions(store).queryKey,
      });
      toast.success(kind === "contact" ? "Contact saved." : "Company saved.");
      onSaved(id);
    } catch {
      toast.error("Could not save this entry.");
      setError(
        "Could not save this entry. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const form = (
        <form id={formId} className="grid gap-3" onSubmit={submit}>
          <Field
            name="name"
            label={kind === "company" ? "Company name" : "Full name"}
            value={entry?.name}
            placeholder={
              kind === "company" ? "Northstar Studio" : "Alex Morgan"
            }
            required
          />
          {kind === "company" ? (
            <>
              <Field
                name="website"
                label="Company website (optional)"
                value={company?.website}
                placeholder="example.com"
              />
              <Field
                name="emails"
                label="Email addresses (comma-separated)"
                type="email"
                value={company?.emails.join(", ")}
                placeholder="careers@example.com, team@example.com"
                multiple
                required
              />
              <Field
                name="profiles"
                label="LinkedIn URLs (comma-separated)"
                value={company?.linkedInProfiles?.join(", ")}
                placeholder="https://www.linkedin.com/company/northstar"
              />
            </>
          ) : (
            <>
              <Field
                name="email"
                label="Email"
                type="email"
                value={contact?.email}
                placeholder="alex@example.com"
              />
              <PickerField
                label="Company"
                placeholder="Choose a company (optional)"
                name="company"
                defaultValue={contact?.companyId || null}
              >
                <SelectItem value="">No company</SelectItem>
                {contact?.companyId &&
                  !data.companies.some(
                    (item) => item.id === contact.companyId,
                  ) && (
                    <SelectItem value={contact.companyId} disabled>
                      Unavailable company
                    </SelectItem>
                  )}
                {data.companies.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </PickerField>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  name="position"
                  label="Position"
                  value={contact?.position}
                  placeholder="Recruiter"
                />
                <Field
                  name="phone"
                  type="tel"
                  label="Phone"
                  value={contact?.phone}
                  placeholder="+1 202 555 0100"
                />
              </div>
              <Field
                name="profile"
                label="LinkedIn URL"
                type="url"
                value={contact?.linkedIn}
                placeholder="https://www.linkedin.com/in/alex"
              />
            </>
          )}
          <Field
            name="tags"
            label="Tags (comma-separated)"
            value={entry?.tags?.join(", ")}
            placeholder="Recruiting, design"
          />
          <FormField>
            <FieldLabel>Notes</FieldLabel>
            <Textarea
              name="notes"
              defaultValue={entry?.notes ?? ""}
              rows={3}
              placeholder="Add a note"
            />
          </FormField>
          {error && <p role="alert">{error}</p>}
        </form>
  );
  const save = (
    <Button form={formId} type="submit" disabled={busy}>
      {entry ? "Save changes" : `Add ${kind}`}
    </Button>
  );
  if (panel)
    return (
      <>
        <SidePanelBody focus="field">{form}</SidePanelBody>
        <SidePanelFooter>
          <Button data-safe-action variant="outline" disabled={busy} onClick={panel.cancel}>
            Cancel
          </Button>
          {save}
        </SidePanelFooter>
      </>
    );
  return (
    <DialogPopup closeProps={{ disabled: busy }}>
      <DialogHeader>
        <DialogTitle>
          {entry ? "Edit" : "Add"} {kind}
        </DialogTitle>
      </DialogHeader>
      <DialogPanel>{form}</DialogPanel>
      <DialogFooter>
        <DialogClose disabled={busy} render={<Button variant="outline" />}>
          Cancel
        </DialogClose>
        {save}
      </DialogFooter>
    </DialogPopup>
  );
}
