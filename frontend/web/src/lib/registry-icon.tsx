import { CaretDown, Check, Search, X } from "@keyline-icons/react/duotone";
import type { ComponentProps } from "react";

const icons = { ChevronDownIcon: CaretDown, CheckIcon: Check, SearchIcon: Search, XIcon: X } as const;

type RegistryIcon = Pick<ComponentProps<"svg">, "className" | "aria-hidden"> & {
  lucide: keyof typeof icons;
  tabler: string;
  hugeicons: string;
  phosphor: string;
  remixicon: string;
  "data-slot"?: string;
};

export function IconPlaceholder(props: RegistryIcon) {
  const Icon = icons[props.lucide];
  return <Icon className={props.className} aria-hidden={props["aria-hidden"] ?? true} data-slot={props["data-slot"]} />;
}
