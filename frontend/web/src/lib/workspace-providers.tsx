import type { ReactNode } from "react";
import { useEffect } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "sonner";

function FeedbackHost() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const root = document.documentElement;
    const frame = requestAnimationFrame(() => {
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", getComputedStyle(root).backgroundColor);
    });
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);
  return (
    <Toaster theme={resolvedTheme === "dark" ? "dark" : "light"} closeButton />
  );
}

export function WorkspaceProviders({ children }: { children: ReactNode }) {
  // index.html sets the theme before paint in this client-rendered app.
  return (
    <ThemeProvider
      scriptProps={{ type: "text/plain" }}
      attribute={["class", "data-theme"]}
      storageKey="orcascout.theme"
      defaultTheme="system"
      enableSystem
    >
      {children}
      <FeedbackHost />
    </ThemeProvider>
  );
}
