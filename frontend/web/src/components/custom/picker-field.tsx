import type { ReactNode } from "react";
import { Label, type SelectProps } from "react-aria-components";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui/select";

type PickerFieldProps = Pick<SelectProps<object>, "name" | "value" | "defaultValue" | "onChange" | "isDisabled"> & {
  label: string;
  layout?: "field";
  placeholder: string;
  children: ReactNode;
};

export function PickerField({ label, layout, placeholder, children, ...props }: PickerFieldProps) {
  return (
    <Select className={layout === "field" ? "grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5" : undefined} placeholder={placeholder} {...props}>
      <Label>{label}</Label>
      <SelectTrigger><SelectValue className={layout === "field" ? "min-w-0 overflow-hidden" : undefined} /></SelectTrigger>
      <SelectContent>{children}</SelectContent>
    </Select>
  );
}
