import "server-only";
import {
  FileEmptyError,
  FileTextError,
  FileTypeError,
} from "~/server/files/errors";

const startsWith = (bytes: Uint8Array, text: string, at = 0) =>
  Buffer.from(bytes.subarray(at, at + text.length)).toString("latin1") === text;

const signatures: [string, (bytes: Uint8Array) => boolean][] = [
  ["image/png", (bytes) => startsWith(bytes, "\x89PNG\r\n\x1a\n")],
  ["image/jpeg", (bytes) => startsWith(bytes, "\xff\xd8\xff")],
  ["image/gif", (bytes) => startsWith(bytes, "GIF8")],
  [
    "image/webp",
    (bytes) => startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8),
  ],
  ["application/pdf", (bytes) => startsWith(bytes, "%PDF-")],
];
const textTypes: Record<string, string> = {
  md: "text/markdown",
  txt: "text/plain",
  csv: "text/csv",
};

/** What a file really is, from its bytes; only plain text has to go by its name. */
export const fileTypeOf = (name: string, bytes: Uint8Array) => {
  if (bytes.length === 0) throw new FileEmptyError();
  const known = signatures.find(([, matches]) => matches(bytes));
  if (known !== undefined) return known[0];
  const textType = textTypes[name.split(".").at(-1)?.toLowerCase() ?? ""];
  if (textType === undefined) throw new FileTypeError();
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (text.includes("\0")) throw new FileTextError();
  } catch {
    throw new FileTextError();
  }
  return textType;
};

/** A name that is safe to show, to put in a header and to quote to the AI. */
export const cleanFileName = (name: string) =>
  name
    .replaceAll(/[\p{Cc}\p{Cf}"<>\\/[\]]+/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(-120) || "file";
