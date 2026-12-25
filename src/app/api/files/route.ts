import { webChatErrorResponse } from "~/server/channels/web-chat-error-response";
import { auth } from "~/server/better-auth";
import { InvalidInputError, UnauthorizedError } from "~/server/errors";
import { uploadRequest } from "~/server/files/upload.schema";
import { receiveFile } from "~/server/files/serve-files";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session === null) return webChatErrorResponse(new UnauthorizedError());
  const input = uploadRequest.safeParse({
    botId: new URL(request.url).searchParams.get("botId"),
    name: request.headers.get("x-file-name"),
  });
  if (!input.success) return webChatErrorResponse(new InvalidInputError());
  return receiveFile(request, { ownerId: session.user.id, ...input.data });
}
