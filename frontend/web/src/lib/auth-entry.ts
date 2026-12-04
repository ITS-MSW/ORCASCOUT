import type { ComponentType } from "react";

export type EntryMode = "sign-in" | "sign-up" | "sso-callback";
export interface EntryProps {
  mode: EntryMode;
  continuation?: boolean;
}
export type AccountEntry = ComponentType<EntryProps>;

export function isAccountPath(path: string) {
  return ["/sign-in", "/sign-up", "/sso-callback"].includes(
    path.replace(/\/$/, ""),
  );
}
