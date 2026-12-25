import "server-only";
import { BotstackError } from "~/server/errors";

export class FileTooLargeError extends BotstackError {
  readonly _tag = "FileTooLargeError";
  readonly trpcCode = "PAYLOAD_TOO_LARGE";
  readonly userMessage = "That file is too large. The limit is 10 MB.";

  constructor() {
    super("upload over the limit");
  }
}

export class FileTypeError extends BotstackError {
  readonly _tag = "FileTypeError";
  readonly trpcCode = "UNSUPPORTED_MEDIA_TYPE";
  readonly userMessage =
    "That file can't be attached. Use a PNG, JPEG, WebP or GIF picture, a PDF, or a MD, TXT or CSV file. Save a spreadsheet as CSV or PDF first.";

  constructor() {
    super("upload of a type the chat doesn't take");
  }
}

export class FileTextError extends BotstackError {
  readonly _tag = "FileTextError";
  readonly trpcCode = "UNSUPPORTED_MEDIA_TYPE";
  readonly userMessage =
    "The text in that file can't be read. Save it as UTF-8 (in Excel: CSV UTF-8) and attach it again.";

  constructor() {
    super("text upload is not UTF-8");
  }
}

export class FileEmptyError extends BotstackError {
  readonly _tag = "FileEmptyError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage = "That file is empty.";

  constructor() {
    super("empty upload");
  }
}
