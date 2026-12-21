export const pdf = "application/pdf";
export const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const cvFormats = {
  pdf, docx, png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
} as const;

export const cvAccept = Object.keys(cvFormats).map(extension => "." + extension).join(",");
export const cvFormatHint = "PDF, PNG, JPEG, WebP or Word (.docx), up to 10 MiB.";
export const cvMaxBytes = 10 * 1024 * 1024;

export function cvMime(extension: string) {
  return Object.entries(cvFormats).find(([ext]) => ext === extension)?.[1];
}

export function cvExtension(mime: string) {
  return Object.entries(cvFormats).find(([, type]) => type === mime)?.[0];
}

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);
const ascii = (value: string) => [...value].map((char) => char.charCodeAt(0));

/**
 * The resume format a file's first bytes show, so a mislabeled upload can't pass as a PDF.
 * Word files are zip archives, so a zip counts as .docx only when the sender says it is one.
 */
export function sniffCvType(bytes: Uint8Array, declared?: string) {
  if (startsWith(bytes, ascii("%PDF-"))) return pdf;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return cvFormats.png;
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return cvFormats.jpg;
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return cvFormats.webp;
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) && declared === docx) return docx;
}
