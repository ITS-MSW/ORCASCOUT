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
  children,
}: {
  title: string;
  submit: () => void;
  action: string;
  busy: boolean;
  error?: string;
  destructive?: boolean;
  finalFocus?: () => HTMLElement | true | null;
  children: ReactNode;
}) {
  const formId = useId();
  return (
    <DialogPopup finalFocus={finalFocus} closeProps={{ disabled: busy }}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <DialogPanel>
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
      </DialogPanel>
      <DialogFooter>
        <DialogClose disabled={busy} render={<Button variant="outline" />}>
          Cancel
        </DialogClose>
        <Button
          form={formId}
          type="submit"
          variant={destructive ? "destructive" : "default"}
          disabled={busy}
        >
          {busy ? "Saving…" : action}
        </Button>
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
