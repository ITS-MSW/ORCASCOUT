import { create } from "zustand";
import { persist } from "zustand/middleware";

export const fontSizes = [14, 15, 16, 17, 18, 19, 20] as const;
function validSize(value: unknown): number {
  return typeof value === "number" && fontSizes.some((size) => size === value)
    ? value
    : 16;
}

export const useDisplayPreferences = create<{
  fontSize: number;
  setFontSize: (size: number) => void;
}>()(
  persist(
    (set) => ({
      fontSize: 16,
      setFontSize: (size) => set({ fontSize: validSize(size) }),
    }),
    {
      name: "orcascout.display.v1",
      partialize: (state) => ({ fontSize: state.fontSize }),
      merge: (stored, current) => ({
        ...current,
        fontSize: validSize((stored as { fontSize?: number } | null)?.fontSize),
      }),
    },
  ),
);

function applySize({ fontSize }: { fontSize: number }) {
  document.documentElement.style.fontSize =
    fontSize === 16 ? "" : String((fontSize / 16) * 100) + "%";
}
applySize(useDisplayPreferences.getState());
useDisplayPreferences.subscribe(applySize);
