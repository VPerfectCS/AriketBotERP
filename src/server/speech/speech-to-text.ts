import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { webChatErrorResponse } from "~/server/channels/web-chat-error-response";
import { enforceRateLimit } from "~/server/clients/rate-limit";
import { log } from "~/server/clients/log";
import { db as appDb } from "~/server/db";
import { readBody } from "~/server/files/read-body";
import { speechProviders } from "~/server/settings/speech-providers.schema";
import { readSpeech } from "~/server/settings/speech-settings";
import {
  NothingHeardError,
  RecordingTooLongError,
  SpeechOffError,
  SpeechServiceError,
} from "~/server/speech/errors";
import { transcribe } from "~/server/speech/transcribe";
import { isSilent, wavBytes, wavSeconds } from "~/server/speech/wav";

const waitMilliseconds = 45_000;

/** POST /api/speech: a WAV recording in, its words out. Nothing of it is kept, and nothing is sent to a bot. */
export const speechToText = async (
  request: Request,
  ownerId: string,
  deps: { db: PrismaClient; enforceRateLimit: typeof enforceRateLimit } = {
    db: appDb,
    enforceRateLimit,
  },
) => {
  try {
    const { connection } = await readSpeech(deps.db);
    if (connection === null) throw new SpeechOffError();
    await deps.enforceRateLimit("speech", ownerId);
    const { maxSeconds } = speechProviders[connection.provider];
    // One second more than the page records, for a slow stop.
    const wav = await readBody(
      request,
      wavBytes(maxSeconds + 1),
      () => new RecordingTooLongError(),
    );
    wavSeconds(wav);
    if (isSilent(wav)) throw new NothingHeardError();
    const text = await transcribe(
      connection,
      wav,
      AbortSignal.any([request.signal, AbortSignal.timeout(waitMilliseconds)]),
    );
    if (text === "") throw new NothingHeardError();
    return Response.json({ text });
  } catch (error) {
    if (error instanceof SpeechServiceError)
      log.warn("The speech service failed", { statusCode: error.status });
    return webChatErrorResponse(error);
  }
};
