import { useCallback, useRef, type ComponentProps } from "react";

import type { DialogPopup } from "../ui/dialog";

export type DialogFocus = Pick<
  ComponentProps<typeof DialogPopup>,
  "ref" | "finalFocus"
>;

// These dialogs are mounted by application state, without a DialogTrigger.
// Move focus during attachment, before the modal hides the opener's subtree.
export function useDialogFocus(keyboardTarget: string) {
  const opener = useRef<HTMLElement | null>(null);
  const ref = useCallback(
    (popup: HTMLDivElement | null) => {
      if (!popup || popup.contains(popup.ownerDocument.activeElement)) return;
      const previous = popup.ownerDocument.activeElement;
      opener.current = previous instanceof HTMLElement ? previous : null;
      const target = previous?.matches(":focus-visible")
        ? popup.querySelector<HTMLElement>(keyboardTarget)
        : null;
      (target ?? popup).focus({ preventScroll: true });
    },
    [keyboardTarget],
  );
  return { ref, finalFocus: opener };
}
