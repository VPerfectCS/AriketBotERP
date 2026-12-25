import "server-only";
import { refusalOfStatus } from "~/server/ai/_utils/service-refusal";
import type { SpeechConnection } from "~/server/settings/speech-providers.schema";
import { SpeechServiceError } from "~/server/speech/errors";
import { transcribe } from "~/server/speech/transcribe";
import { toneWav } from "~/server/speech/wav";

const waitMilliseconds = 15_000;

/** Sends one second of a tone, to see that the service takes the key and the model. */
export const testSpeech = async (connection: SpeechConnection) => {
  const startedAt = performance.now();
  try {
    await transcribe(
      connection,
      toneWav(),
      AbortSignal.timeout(waitMilliseconds),
    );
    return {
      ok: true as const,
      milliseconds: Math.round(performance.now() - startedAt),
    };
  } catch (error) {
    const status =
      error instanceof SpeechServiceError ? error.status : undefined;
    return {
      ok: false as const,
      message:
        status === undefined
          ? "The service didn't answer. Try again."
          : refusalOfStatus(status),
    };
  }
};
