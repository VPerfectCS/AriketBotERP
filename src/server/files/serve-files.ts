import "server-only";
import { webChatErrorResponse } from "~/server/channels/web-chat-error-response";
import { enforceRateLimit } from "~/server/clients/rate-limit";
import { db } from "~/server/db";
import { readOwnFile, saveFile } from "~/server/files/chat-files";
import { FileTooLargeError } from "~/server/files/errors";
import { maxFileBytes } from "~/server/files/files.schema";
import { readBody } from "~/server/files/read-body";

/** POST /api/files: the body is the file itself. Answers with what the message needs to refer to it. */
export const receiveFile = async (
  request: Request,
  input: { ownerId: string; botId: string; name: string },
) => {
  try {
    await enforceRateLimit("file-upload", input.ownerId);
    const bytes = await readBody(
      request,
      maxFileBytes,
      () => new FileTooLargeError(),
    );
    return Response.json(await saveFile(db, { ...input, bytes }));
  } catch (error) {
    return webChatErrorResponse(error);
  }
};

/** GET /api/files/[id]: pictures show in the page, everything else downloads, and nothing in a file can run. */
export const serveFile = async (input: { ownerId: string; id: string }) => {
  try {
    const { bytes, mediaType, name } = await readOwnFile(db, input);
    const shown = mediaType.startsWith("image/") ? "inline" : "attachment";
    return new Response(bytes, {
      headers: {
        "content-type": mediaType.startsWith("text/")
          ? `${mediaType}; charset=utf-8`
          : mediaType,
        "content-disposition": `${shown}; filename*=UTF-8''${encodeURIComponent(name).replaceAll(/['()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16)}`)}`,
        "content-security-policy": "default-src 'none'; sandbox",
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-cache",
      },
    });
  } catch (error) {
    return webChatErrorResponse(error);
  }
};
