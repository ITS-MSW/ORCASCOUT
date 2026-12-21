// Validates the resumes that agents send to the HTTP API. A resume is a named file
// (PDF, Word or an image, as in the Resume library) with optional plain text for agents to read.

import { cvFormatHint, cvMaxBytes, cvMime, cvExtension, sniffCvType } from "../cv-formats";
import { InputError, parse, record, text, type Parsed } from "./input";

export const resumeLimits = {
  name: 200,
  text: 50_000,
  // Base64 grows a file by a third; leave room for the name and text.
  jsonBody: Math.ceil((cvMaxBytes * 4) / 3) + 128 * 1024,
  listMax: 100,
} as const;

export type ResumeFile = { bytes: Uint8Array; contentType: string };

export interface ResumeInput {
  name: string;
  text?: string;
  /** A file the agent already uploaded to an upload URL. */
  fileId?: string;
  /** A file sent in the request. */
  file?: ResumeFile;
}

export interface ResumeUpdate {
  name?: string;
  text?: string | null;
}

const createFields = ["name", "text", "fileId", "file"] as const;
const fileFields = ["base64", "contentType", "filename"] as const;
const updateFields = ["name", "text"] as const;

/** The declared type from a MIME type or a file name, if either is a resume format. */
function declaredType(contentType?: string, filename?: string) {
  const type = contentType?.split(";")[0].trim().toLowerCase();
  if (type && cvExtension(type)) return type;
  const extension = filename?.split(".").pop()?.toLowerCase();
  return extension ? cvMime(extension) : undefined;
}

/**
 * The resume format of a file from its size and first bytes, checked against the type the sender gave.
 * Throws InputError with what to fix.
 */
export function fileType(head: Uint8Array, size: number, contentType?: string, filename?: string) {
  if (!size) throw new InputError("The file is empty.");
  if (size > cvMaxBytes) throw new InputError("The file is larger than 10 MiB.");
  const declared = declaredType(contentType, filename);
  const detected = sniffCvType(head, declared);
  if (!detected)
    throw new InputError(
      `Send a resume file: ${cvFormatHint}` + (head[0] === 0x50 && head[1] === 0x4b ? " Send a Word file with its .docx type." : ""),
    );
  if (declared && declared !== detected)
    throw new InputError(`The file is a ${cvExtension(detected)}, not a ${cvExtension(declared)}. Send it with its real type.`);
  return detected;
}

function checkFile(bytes: Uint8Array, contentType?: string, filename?: string): ResumeFile {
  return { bytes, contentType: fileType(bytes, bytes.length, contentType, filename) };
}

/** fileType as a Parsed result, for files an agent uploaded to an upload URL. */
export const parseStoredFile = (head: Uint8Array, size: number, contentType?: string) =>
  parse(() => fileType(head, size, contentType));

function decodeBase64(value: unknown) {
  if (typeof value !== "string" || !value.trim()) throw new InputError("file.base64 is required: the file's bytes in base64.");
  const data = value.replace(/^data:[^,]*;base64,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new InputError("file.base64 isn't valid base64.");
  let binary: string;
  try {
    binary = atob(data);
  } catch {
    throw new InputError("file.base64 isn't valid base64.");
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function resumeText(fields: Record<string, unknown>) {
  return text(fields, "text", resumeLimits.text);
}

/** A JSON body: `name`, then the file as `fileId` (from an upload URL) or `file` (base64), and optional `text`. */
export function parseResumeInput(body: unknown): Parsed<ResumeInput> {
  return parse(() => {
    const fields = record(body, createFields);
    const name = text(fields, "name", resumeLimits.name, true)!;
    const hasId = fields.fileId !== undefined && fields.fileId !== null;
    const hasFile = fields.file !== undefined && fields.file !== null;
    if (hasId === hasFile)
      throw new InputError("Send the file once: fileId from an upload URL, or file with base64.");
    const input: ResumeInput = { name, text: resumeText(fields) };
    if (hasId) input.fileId = text(fields, "fileId", 128, true);
    else {
      const file = record(fields.file, fileFields);
      const contentType = text(file, "contentType", 200);
      const filename = text(file, "filename", 255);
      input.file = checkFile(decodeBase64(file.base64), contentType, filename);
    }
    return input;
  });
}

/** A raw file body, with the version name in the `name` query parameter. */
export function parseResumeUpload(bytes: Uint8Array, contentType: string | null, params: URLSearchParams): Parsed<ResumeInput> {
  return parse(() => {
    const name = text({ name: params.get("name") ?? undefined }, "name", resumeLimits.name, true)!;
    const unknown = [...params.keys()].filter((key) => key !== "name" && key !== "filename");
    if (unknown.length) throw new InputError(`Unknown parameter ${unknown.join(", ")}. Send name, and filename if you like.`);
    const type = contentType?.split(";")[0].trim().toLowerCase();
    const declared = type === "application/octet-stream" ? undefined : (type ?? undefined);
    return { name, file: checkFile(bytes, declared, params.get("filename") ?? undefined) };
  });
}

/** Rename a resume or change its text. `null` or "" clears the text. */
export function parseResumeUpdate(body: unknown): Parsed<ResumeUpdate> {
  return parse(() => {
    const fields = record(body, updateFields);
    const update: ResumeUpdate = {};
    if ("name" in fields) update.name = text(fields, "name", resumeLimits.name, true)!;
    if ("text" in fields) update.text = resumeText(fields) ?? null;
    if (!Object.keys(update).length) throw new InputError("Send name, text or both.");
    return update;
  });
}
