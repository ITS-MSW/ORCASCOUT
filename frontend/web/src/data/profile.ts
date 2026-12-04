import { beforeBrowserRead } from "../lib/browser-workspace";
import { api } from "@orcascout/backend/api";
import { queryOptions } from "@tanstack/react-query";
import type { BoardStore } from "./jobs";
import { usesLibraryFixtures, accountClient, readBrowserData, writeBrowserData } from "./library-account";

export type ProfileFields = { title: string; skills: string[]; timezone: string; defaultSignature: string };
const initial: ProfileFields = { title: "", skills: [], timezone: "UTC", defaultSignature: "" };
export const profileOptions = (store: BoardStore) => queryOptions({
  queryKey: ["profile", store.scope],
  queryFn: async (): Promise<ProfileFields> => {
    if (usesLibraryFixtures(store)) {
      await beforeBrowserRead();
      return readBrowserData("profile.v1", initial);
    }
    const viewer = await (await accountClient(store)).query(api.users.getViewer, {});
    if (!viewer) throw new Error("Could not load your profile.");
    return { title: viewer.title ?? "", skills: viewer.skills ?? [], timezone: viewer.timezone ?? "UTC",
      defaultSignature: viewer.defaultSignature ?? "" };
  },
  staleTime: 20_000,
  retry: false,
});

export async function saveProfile(store: BoardStore, fields: ProfileFields) {
  if (!fields.title.trim()) throw new Error("Enter a job title.");
  if (usesLibraryFixtures(store)) return writeBrowserData("profile.v1", fields);
  await (await accountClient(store)).mutation(api.users.updateProfile, fields);
}
