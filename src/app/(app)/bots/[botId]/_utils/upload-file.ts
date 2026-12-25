import type { FileUIPart } from "ai";

import { postBytes } from "~/app/_utils/post-bytes";
import { uploadedFile } from "~/server/files/upload.schema";

/** Uploads one chosen file for a bot; gives the message part that refers to it, or why it wasn't taken. */
export const uploadFile = async (
  botId: string,
  file: File,
): Promise<{ part: FileUIPart } | { problem: string }> => {
  const answer = await postBytes(
    `/api/files?botId=${encodeURIComponent(botId)}`,
    file,
    { "x-file-name": encodeURIComponent(file.name) },
  );
  return answer.ok
    ? { part: { type: "file", ...uploadedFile.parse(answer.body) } }
    : { problem: `${file.name}: ${answer.message}` };
};
