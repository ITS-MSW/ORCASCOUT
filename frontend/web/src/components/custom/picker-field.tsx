import { Children, isValidElement, type ReactNode } from "react";
import {
  Select,
  SelectItem,
  SelectLabel,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

interface PickerFieldProps {
  label: string;
  layout?: "field";
  placeholder: string;
  name?: string;
  value?: string | null;
  defaultValue?: string | null;
  onChange?: (value: string | null) => void;
  isDisabled?: boolean;
  children: ReactNode;
}

// Base UI needs the labels before a closed popup has mounted its options.
function options(children: ReactNode): { value: string; label: ReactNode }[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ value?: string; children?: ReactNode }>(child))
      return [];
    if (child.type === SelectItem && typeof child.props.value === "string") {
      return [{ value: child.props.value, label: child.props.children }];
    }
    return options(child.props.children);
  });
}

export function PickerField({
  label,
  placeholder,
  layout,
  children,
  onChange,
  isDisabled,
  ...props
}: PickerFieldProps) {
  return (
    <div
      className={
        layout === "field" ? "grid w-full min-w-0 gap-1.5" : "grid gap-1.5"
      }
    >
      <Select<string>
        items={options(children)}
        disabled={isDisabled}
        onValueChange={onChange}
        {...props}
      >
        <SelectLabel>{label}</SelectLabel>
        <SelectTrigger>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectPopup>{children}</SelectPopup>
      </Select>
    </div>
  );
}
