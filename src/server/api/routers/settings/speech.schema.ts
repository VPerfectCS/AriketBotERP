import { z } from "zod";
import { speechChoice } from "~/server/settings/speech-providers.schema";

export const speechOutput = z.object({
  locked: z.boolean(),
  choice: speechChoice.nullable(),
});
/** `apiKey` null keeps the key already saved for that service. */
export const speechInput = z.object({
  choice: speechChoice,
  apiKey: z.string().trim().min(1).max(500).nullable(),
});
export const testSpeechOutput = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), milliseconds: z.number() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);
export const okOutput = z.object({ ok: z.literal(true) });
