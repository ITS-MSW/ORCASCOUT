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
