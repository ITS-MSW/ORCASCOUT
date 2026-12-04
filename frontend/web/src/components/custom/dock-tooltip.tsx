import { useSyncExternalStore, type ReactElement } from "react";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";

const bottomDock = window.matchMedia("(max-width: 700px)");

function subscribe(listener: () => void) {
  bottomDock.addEventListener("change", listener);
  return () => bottomDock.removeEventListener("change", listener);
}

function isBottomDock() {
  return bottomDock.matches;
}

export function DockTooltip({ label, children }: { label: string; children: ReactElement }) {
  const bottom = useSyncExternalStore(subscribe, isBottomDock);
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipPopup side={bottom ? "top" : "right"}>{label}</TooltipPopup>
    </Tooltip>
  );
}
