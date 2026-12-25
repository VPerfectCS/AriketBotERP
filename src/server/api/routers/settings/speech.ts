import {
  okOutput,
  speechInput,
  speechOutput,
  testSpeechOutput,
} from "./speech.schema";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import {
  readSpeech,
  saveSpeech,
  withSavedSpeechKey,
} from "~/server/settings/speech-settings";
import { testSpeech } from "~/server/speech/test-speech";

/** The optional service behind the chat's microphone. Administrators only; a saved key is never sent back. */
export const speechRouter = createTRPCRouter({
  get: adminProcedure.output(speechOutput).query(async ({ ctx }) => {
    const { connection, locked } = await readSpeech(ctx.db);
    return { locked, choice: connection };
  }),
  test: adminProcedure
    .input(speechInput)
    .output(testSpeechOutput)
    .mutation(async ({ ctx, input }) =>
      testSpeech(await withSavedSpeechKey(ctx.db, input.choice, input.apiKey)),
    ),
  save: adminProcedure
    .input(speechInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveSpeech(
        ctx.db,
        await withSavedSpeechKey(ctx.db, input.choice, input.apiKey),
      );
      return { ok: true } as const;
    }),
  clear: adminProcedure.output(okOutput).mutation(async ({ ctx }) => {
    await saveSpeech(ctx.db, null);
    return { ok: true } as const;
  }),
});
