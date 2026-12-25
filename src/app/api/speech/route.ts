import { webChatErrorResponse } from "~/server/channels/web-chat-error-response";
import { auth } from "~/server/better-auth";
import { UnauthorizedError } from "~/server/errors";
import { speechToText } from "~/server/speech/speech-to-text";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (session === null) return webChatErrorResponse(new UnauthorizedError());
  return speechToText(request, session.user.id);
}
