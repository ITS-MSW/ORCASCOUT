import type { ReactNode } from "react";
import { create } from "zustand";
import { createPortal } from "react-dom";
interface TopBarState {
  outlet: HTMLDivElement | null;
  setOutlet: (outlet: HTMLDivElement | null) => void;
}

export const useTopBar = create<TopBarState>((set) => ({
  outlet: null,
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
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && outlet && createPortal(action, outlet)}
    </header>
  );
}
