import type { ReactNode } from "react";
import { canOpenLibrary } from "../../data/library-account";
import { useWorkspace } from "../../lib/workspace";
import { SignInPanel } from "./account-actions";

export function LibraryAccess({ children }: { children: ReactNode }) {
  const { store } = useWorkspace();
  return canOpenLibrary(store) ? children : <SignInPanel />;
}
