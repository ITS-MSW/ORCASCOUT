import { docx, pdf } from "@orcascout/backend/cv-formats";
import type { BoardStore } from "./jobs";
import { readCvFile, storedFileType } from "./cvs";

const width = 640;
const maxHeight = 480;

export async function cvThumbnail(store: BoardStore, id: string, signal: AbortSignal) {
  const blob = await readCvFile(store, id, signal);
  const type = await storedFileType(blob);
  signal.throwIfAborted();
  if (type === docx) return { message: "Word document" };
  const canvas = document.createElement("canvas");
  canvas.width = width;

  if (type === pdf) {
    const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
      import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]);
    GlobalWorkerOptions.workerSrc = worker.default;
    const data = await blob.arrayBuffer();
    signal.throwIfAborted();
    const assets = new URL(import.meta.env.BASE_URL + "pdf-assets/", window.location.origin);
    const task = getDocument({
      data,
      cMapUrl: new URL("cmaps/", assets).href,
      standardFontDataUrl: new URL("standard_fonts/", assets).href,
      wasmUrl: new URL("wasm/", assets).href,
      iccUrl: new URL("iccs/", assets).href,
    });
    const cancel = () => { void task.destroy(); };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const document = await task.promise;
      const page = await document.getPage(1);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      canvas.height = Math.min(maxHeight, Math.ceil(viewport.height));
      await page.render({ canvas, viewport }).promise;
    } finally {
      signal.removeEventListener("abort", cancel);
      await task.destroy();
    }
  } else if (["image/png", "image/jpeg", "image/webp"].includes(type)) {
    const image = await createImageBitmap(blob);
    try {
      signal.throwIfAborted();
      const scaledHeight = Math.max(1, Math.round(width * image.height / image.width));
      canvas.height = Math.min(maxHeight, scaledHeight);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Preview unavailable.");
      context.drawImage(image, 0, 0, width, scaledHeight);
    } finally {
      image.close();
    }
  } else {
    return { message: "Preview unavailable" };
  }
  signal.throwIfAborted();
  return { src: canvas.toDataURL("image/webp", 0.9) };
}
