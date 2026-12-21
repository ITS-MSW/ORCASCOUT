import { beforeBrowserRead } from "../lib/browser-workspace";
import { cvExtension, cvFormatHint, cvMaxBytes, cvMime, pdf } from "@orcascout/backend/cv-formats";
import { api } from "@orcascout/backend/api";
import type { Id } from "@orcascout/backend/dataModel";
import { queryOptions } from "@tanstack/react-query";
import { browserCvs, type CvVersion } from "./cv-files";
import { unlinkLocalResume, type BoardStore } from "./jobs";
import { usesLibraryFixtures, accountClient } from "./library-account";

export function fileType(file: File) {
  const type = cvMime(file.name.split(".").pop()?.toLowerCase() ?? "");
  if (!type || (file.type && file.type !== type && file.type !== "application/octet-stream")) throw new Error(cvFormatHint);
  if (!file.size || file.size > cvMaxBytes) throw new Error("Choose a nonempty file up to 10 MiB.");
  return type;
}

export async function storedFileType(blob: Blob) {
  if (await blob.slice(0, 5).text() === "%PDF-") return pdf;
  return cvExtension(blob.type) ? blob.type : "application/octet-stream";
}

export const cvsOptions = (store: BoardStore) => queryOptions({
  queryKey: ["cvs", store.scope],
  queryFn: async (): Promise<CvVersion[]> => {
    if (usesLibraryFixtures(store)) {
      await beforeBrowserRead();
      return browserCvs.list();
    }
    const rows = await (await accountClient(store)).query(api.cvs.getCVs, {});
    return rows.map(({ _id, name, createdAt, fileRef }) => ({ id: _id, name, createdAt, hasFile: Boolean(fileRef) }));
  },
  staleTime: 20_000,
  retry: false,
});

export async function uploadCv(store: BoardStore, file: File, name: string, uploaded: Id<"_storage"> | undefined,
  remember: (id: Id<"_storage">) => void) {
  const contentType = fileType(file);
  if (!name.trim()) throw new Error("Enter a version name.");
  if (usesLibraryFixtures(store)) return browserCvs.add(file.slice(0, file.size, contentType), name.trim());
  const client = await accountClient(store);
  let storageId = uploaded;
  if (!storageId) {
    const url = await client.mutation(api.cvs.generateUploadUrl, {});
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": contentType }, body: file });
    if (!response.ok) throw new Error("Upload failed. Check your connection and try again.");
    const payload = await response.json();
    if (typeof payload?.storageId !== "string") throw new Error("The upload could not be confirmed.");
    storageId = payload.storageId as Id<"_storage">;
    remember(storageId);
  }
  await (await accountClient(store)).mutation(api.cvs.saveCV, { storageId, name: name.trim() });
}

export async function renameCv(store: BoardStore, id: string, name: string) {
  if (!name.trim()) throw new Error("Enter a version name.");
  if (usesLibraryFixtures(store)) return browserCvs.rename(id, name.trim());
  await (await accountClient(store)).mutation(api.cvs.updateCVName, { cvId: id as Id<"cv_versions">, name: name.trim() });
}
export async function removeCv(store: BoardStore, id: string) {
  if (usesLibraryFixtures(store)) {
    await browserCvs.remove(id);
    return unlinkLocalResume(id);
  }
  await (await accountClient(store)).mutation(api.cvs.deleteCV, { cvId: id as Id<"cv_versions"> });
}

export async function readCvFile(store: BoardStore, id: string, signal: AbortSignal) {
  if (usesLibraryFixtures(store)) {
    const file = await browserCvs.file(id);
    if (!file) throw new Error("This file is unavailable.");
    return file;
  }
  // A deployment without the owner-checked cvId contract must reject this request.
  const url = await (await accountClient(store)).query(api.cvs.getCVUrl, { cvId: id as Id<"cv_versions"> });
  if (!url) throw new Error("This file is unavailable.");
  const response = await fetch(url, { signal, referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("This file is unavailable.");
  return response.blob();
}
