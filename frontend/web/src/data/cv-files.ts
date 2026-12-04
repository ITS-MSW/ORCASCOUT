import { browserKey } from "../lib/browser-workspace";
import { browserId } from "./library-account";

export type CvVersion = { id: string; name: string; createdAt: number; hasFile: boolean };

async function openLibrary(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(browserKey("orcascout-cv-library"), 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("versions", { keyPath: "id" });
      request.result.createObjectStore("files");
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(names: string[], mode: IDBTransactionMode, run: (tx: IDBTransaction) => Promise<T>) {
  const db = await openLibrary();
  try {
    const tx = db.transaction(names, mode);
    const committed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("File storage is unavailable."));
    });
    const [value] = await Promise.all([run(tx), committed]);
    return value;
  } finally {
    db.close();
  }
}

export const browserCvs = {
  async list(): Promise<CvVersion[]> {
    const rows = await transaction(["versions"], "readonly", (tx) => result<CvVersion[]>(tx.objectStore("versions").getAll()));
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  },
  async add(file: Blob, name: string, fixture?: { id: string; createdAt: number }) {
    const id = fixture?.id ?? browserId();
    await transaction(["versions", "files"], "readwrite", async (tx) => {
      await Promise.all([
        result(tx.objectStore("files").put(file, id)),
        result(tx.objectStore("versions").put({ id, name, createdAt: fixture?.createdAt ?? Date.now(), hasFile: true })),
      ]);
    });
  },
  async rename(id: string, name: string) {
    await transaction(["versions"], "readwrite", async (tx) => {
      const versions = tx.objectStore("versions");
      const row = await result<CvVersion | undefined>(versions.get(id));
      if (!row) throw new Error("This version is no longer available.");
      await result(versions.put({ ...row, name }));
    });
  },
  async file(id: string) {
    return transaction(["files"], "readonly", (tx) => result<Blob | undefined>(tx.objectStore("files").get(id)));
  },
  async remove(id: string) {
    await transaction(["versions", "files"], "readwrite", async (tx) => {
      await Promise.all([result(tx.objectStore("versions").delete(id)), result(tx.objectStore("files").delete(id))]);
    });
  },
};
