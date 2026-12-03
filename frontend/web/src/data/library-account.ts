import { browserKey, mirageEnabled } from "../lib/browser-workspace";
import type { BoardStore } from "./jobs";

export function usesLibraryFixtures(store: BoardStore) {
  return mirageEnabled && store.scope === "local";
}

export function canOpenLibrary(store: BoardStore) {
  return usesLibraryFixtures(store) || (store.scope.startsWith("account:") && Boolean(store.client));
}

export function accountClient(store: BoardStore) {
  if (!store.scope.startsWith("account:") || !store.client) throw new Error("Sign in to access your account.");
  return store.client();
}

export function readBrowserData<T>(key: string, initial: T): T {
  const raw = localStorage.getItem(browserKey("orcascout." + key));
  return raw === null ? initial : JSON.parse(raw);
}

export function writeBrowserData<T>(key: string, value: T) {
  localStorage.setItem(browserKey("orcascout." + key), JSON.stringify(value));
}

export function browserId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16)).join("-");
}
