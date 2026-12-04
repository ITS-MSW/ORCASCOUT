import type { ReactNode } from "react";
import { create } from "zustand";
import { createPortal } from "react-dom";
interface TopBarState {
  outlet: HTMLDivElement | null;
  headingOutlet: HTMLDivElement | null;
  setHeadingOutlet: (outlet: HTMLDivElement | null) => void;
  setOutlet: (outlet: HTMLDivElement | null) => void;
}

export const useTopBar = create<TopBarState>((set) => ({
  outlet: null,
  headingOutlet: null,
  setHeadingOutlet: (headingOutlet) => set({ headingOutlet }),
  setOutlet: (outlet) => set({ outlet }),
}));
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const outlet = useTopBar((state) => state.outlet);
  const headingOutlet = useTopBar((state) => state.headingOutlet);
  return (
    <>
      {headingOutlet && createPortal(<h1>{title}</h1>, headingOutlet)}
      {description && <p className="mb-2.5 text-sm text-muted-foreground">{description}</p>}
      {action && outlet && createPortal(action, outlet)}
    </>
  );
}
