import { beforeBrowserRead } from "../lib/browser-workspace";
import { api } from "@orcascout/backend/api";
import type { Id } from "@orcascout/backend/dataModel";
import { queryOptions } from "@tanstack/react-query";
import type { BoardStore } from "./jobs";
import { usesLibraryFixtures, accountClient, browserId, readBrowserData, writeBrowserData } from "./library-account";

export type TemplateDraft = { title: string; subject?: string; body: string; tags: string[] };
export type Template = TemplateDraft & { id: string; createdAt: number };
const localKey = "templates.v1";
const browserTemplates = () => readBrowserData<Template[]>(localKey, []);

export const templatesOptions = (store: BoardStore) => queryOptions({
  queryKey: ["templates", store.scope],
  queryFn: async (): Promise<Template[]> => {
    if (usesLibraryFixtures(store)) {
      await beforeBrowserRead();
      return browserTemplates();
    }
    const rows = await (await accountClient(store)).query(api.templates.list, {});
    return rows.map(({ _id, title, subject, body, tags, createdAt }) =>
      ({ id: _id, title, subject, body, tags: tags ?? [], createdAt }));
  },
  staleTime: 20_000,
  retry: false,
});

export function matchesTemplate(row: Template, search: string, tags: string[]) {
  const term = search.trim().toLowerCase();
  return [row.title, row.subject ?? "", row.body].some((value) => value.toLowerCase().includes(term))
    && (!tags.length || tags.some((tag) => row.tags.includes(tag)));
}

export async function saveTemplate(store: BoardStore, draft: TemplateDraft, id?: string) {
  if (!draft.title.trim() || !draft.body.trim()) throw new Error("Enter a title and message.");
  if (usesLibraryFixtures(store)) {
    const rows = browserTemplates();
    if (id && !rows.some((row) => row.id === id)) throw new Error("This template is no longer available.");
    const savedId = id ?? browserId();
    writeBrowserData(localKey, id ? rows.map((row) => row.id === id ? { ...row, ...draft } : row) :
      [{ ...draft, id: savedId, createdAt: Date.now() }, ...rows]);
    return savedId;
  }
  const client = await accountClient(store);
  return id ? client.mutation(api.templates.update, { id: id as Id<"email_templates">, ...draft })
    : client.mutation(api.templates.create, draft);
}

export async function removeTemplate(store: BoardStore, id: string) {
  if (usesLibraryFixtures(store)) {
    writeBrowserData(localKey, browserTemplates().filter((row) => row.id !== id));
    return;
  }
  await (await accountClient(store)).mutation(api.templates.remove, { id: id as Id<"email_templates"> });
}
