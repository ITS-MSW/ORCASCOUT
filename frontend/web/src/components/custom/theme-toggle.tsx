import { useEffect, useState } from "react";
import { Sun, Moon } from "@keyline-icons/react/duotone";
import { Button } from "../ui/button";

type Theme = "light" | "dark";
const storageKey = "orcascout.theme";

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", theme === "dark");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", getComputedStyle(root).backgroundColor);
}
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  function toggle() {
    const next =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    apply(next);
    setTheme(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      /* Keep the tab preference in memory. */
    }
  }
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function sync() {
      let choice: string | null = null;
      try {
        choice = localStorage.getItem(storageKey);
      } catch {
        return;
      }
      const next =
        choice === "light" || choice === "dark"
          ? choice
          : media.matches
            ? "dark"
            : "light";
      apply(next);
      setTheme(next);
    }
    function storage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) sync();
    }
    function shortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.key.toLowerCase() !== "d" ||
        event.metaKey ||
        event.altKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return;
      if (
        event
          .composedPath()
          .some(
            (node) =>
              node instanceof HTMLElement &&
              (node.isContentEditable ||
                node.matches(
                  'input,textarea,select,[role="textbox"],[role="combobox"]',
                )),
          )
      )
        return;
      if (
        document.querySelector(
          '[role="dialog"] input,[role="dialog"] textarea,[role="dialog"] [contenteditable="true"],dialog[open] input,dialog[open] textarea',
        )
      )
        return;
      event.preventDefault();
      toggle();
    }
    sync();
    media.addEventListener("change", sync);
    window.addEventListener("storage", storage);
    window.addEventListener("keydown", shortcut);
    return () => {
      media.removeEventListener("change", sync);
      window.removeEventListener("storage", storage);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);
  const label =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <span title={label + " (D)"} className="inline-flex">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        aria-keyshortcuts="D"
        onPress={toggle}
      >
        <Icon aria-hidden />
      </Button>
    </span>
  );
}
