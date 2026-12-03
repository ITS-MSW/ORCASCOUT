import { toast } from "sonner";
import { useState, type FormEvent, type HTMLInputTypeAttribute } from "react";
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
  Dialog,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SelectItem } from "../ui/select";
import type { DialogFocus } from "./use-dialog-focus";
import { PickerField } from "./picker-field";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";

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
    <FormField className="grid gap-1">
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
  onClose,
  onSaved,
  focus,
}: {
  kind: DirectoryEntry["kind"];
  entry?: DirectoryEntry;
  onClose: () => void;
  onSaved: (id: string) => void;
  focus?: DialogFocus;
}) {
  const { store } = useWorkspace();
  const cache = useQueryClient();
  const { data } = useSuspenseQuery(directoryOptions(store));
  const company = entry?.kind === "company" ? entry : undefined;
  const contact = entry?.kind === "contact" ? entry : undefined;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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
              { ...common, emails, linkedInProfiles: profiles },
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
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogPopup {...focus} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {entry ? "Edit" : "Add"} {kind}
          </DialogTitle>
        </DialogHeader>
        <DialogPanel className="grid gap-4">
          <form
            className="grid max-h-[70dvh] gap-3 overflow-y-auto"
            onSubmit={submit}
          >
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
            <FormField className="grid gap-1">
              <FieldLabel>Notes</FieldLabel>
              <Textarea
                name="notes"
                defaultValue={entry?.notes ?? ""}
                rows={3}
                placeholder="Add a note"
              />
            </FormField>
            {error && <p role="alert">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onClose}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {entry ? "Save changes" : `Add ${kind}`}
              </Button>
            </div>
          </form>
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
