import { webChatErrorResponse } from "~/server/channels/web-chat-error-response";
import { auth } from "~/server/better-auth";
import { UnauthorizedError } from "~/server/errors";
import { serveFile } from "~/server/files/serve-files";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session === null) return webChatErrorResponse(new UnauthorizedError());
  return serveFile({ ownerId: session.user.id, id: (await params).id });
}
