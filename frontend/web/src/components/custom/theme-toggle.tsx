import { useEffect, useCallback } from "react";
import { useTheme } from "next-themes";
import { Sun, Moon } from "@keyline-icons/react/duotone";
import { Button } from "../ui/button";

export function ThemeToggle() {
  const { resolvedTheme: theme, setTheme } = useTheme();
  const toggle = useCallback(
    () => setTheme(theme === "dark" ? "light" : "dark"),
    [theme, setTheme],
  );
  useEffect(() => {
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
                  'input,textarea,select,[role="textbox"],[role="combobox"],[role="option"],[role="listbox"]',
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
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [toggle]);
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
        onClick={toggle}
      >
        <Icon aria-hidden />
      </Button>
    </span>
  );
}
