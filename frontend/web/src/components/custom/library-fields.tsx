import type { ReactNode } from "react";
import { Label, TextField } from "react-aria-components";
import { Textarea } from "../ui/textarea";
import { Button } from "../ui/button";
import { Dialog, DialogTitle } from "../ui/dialog";
import { Input } from "../ui/input";

export function LibraryField({ label, value, onChange, placeholder, multiline = false, required = false }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  required?: boolean;
}) {
  return (
    <TextField className="grid gap-1.5" value={value} onChange={onChange} isRequired={required}>
      <Label className="text-sm font-medium">{label}</Label>
      {multiline
        ? <Textarea placeholder={placeholder} required={required} />
        : <Input placeholder={placeholder} required={required} />}
    </TextField>
  );
}

export function LibraryDialog({ title, close, submit, action, busy, error, destructive, children }: {
  title: string; close: () => void; submit: () => void; action: string;
  busy: boolean; error?: string; destructive?: boolean; children: ReactNode;
}) {
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open && !busy) close(); }} isDismissable={!busy} showCloseButton={false}>
      <DialogTitle>{title}</DialogTitle>
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (!busy) submit(); }}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4">{children}</fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" isDisabled={busy} onPress={close}>Cancel</Button>
          <Button type="submit" variant={destructive ? "destructive" : "default"} isDisabled={busy}>{busy ? "Saving…" : action}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function LibraryMessage({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return <div className="panel flex flex-wrap items-center justify-between gap-3">
    <p className="text-sm text-muted-foreground">{children}</p>
    {retry && <Button variant="outline" onPress={retry}>Try again</Button>}
  </div>;
}
