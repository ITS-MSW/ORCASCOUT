import { useId, type ReactNode } from "react";
import { Field as FormField, FieldLabel } from "../ui/field";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import {
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SidePanelBody, SidePanelFooter } from "./side-panel";

export function LibraryField({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  required?: boolean;
}) {
  return (
    <FormField>
      <FieldLabel>{label}</FieldLabel>
      {multiline ? (
        <Textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
        />
      ) : (
        <Input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required={required}
        />
      )}
    </FormField>
  );
}

export function LibraryDialog({
  title,
  submit,
  action,
  busy,
  error,
  destructive,
  finalFocus,
  panel,
  children,
}: {
  title: string;
  submit: () => void;
  action: string;
  busy: boolean;
  error?: string;
  destructive?: boolean;
  finalFocus?: () => HTMLElement | true | null;
  /** Show the form inside a details panel, whose bar names it, instead of a dialog. */
  panel?: { cancel: () => void };
  children: ReactNode;
}) {
  const formId = useId();
  const form = (
        <form
          id={formId}
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy) submit();
          }}
        >
          <fieldset disabled={busy} className="grid min-w-0 gap-4">
            {children}
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive-foreground">
              {error}
            </p>
          )}
        </form>
  );
  const submitButton = (
    <Button
      form={formId}
      type="submit"
      variant={destructive ? "destructive" : "default"}
      disabled={busy}
    >
      {busy ? "Saving…" : action}
    </Button>
  );
  if (panel)
    return (
      <>
        <SidePanelBody focus={destructive ? "safe" : "field"}>{form}</SidePanelBody>
        <SidePanelFooter>
          <Button data-safe-action variant="outline" disabled={busy} onClick={panel.cancel}>
            Cancel
          </Button>
          {submitButton}
        </SidePanelFooter>
      </>
    );
  return (
    <DialogPopup finalFocus={finalFocus} closeProps={{ disabled: busy }}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <DialogPanel>{form}</DialogPanel>
      <DialogFooter>
        <DialogClose disabled={busy} render={<Button variant="outline" />}>
          Cancel
        </DialogClose>
        {submitButton}
      </DialogFooter>
    </DialogPopup>
  );
}

export function LibraryMessage({
  children,
  retry,
}: {
  children: ReactNode;
  retry?: () => void;
}) {
  return (
    <div className="panel flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">{children}</p>
      {retry && (
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}
