import { createContext, useContext } from "react";
import { guest, type BoardStore } from "../data/jobs";
export interface Workspace {
  store: BoardStore;
  accountName?: string;
  authMessage: string;
  signIn?: () => void;
  signOut?: () => Promise<void>;
}
export const WorkspaceContext = createContext<Workspace>({
  store: guest,
  authMessage: "Sign in to open your account.",
});
export const useWorkspace = () => useContext(WorkspaceContext);
