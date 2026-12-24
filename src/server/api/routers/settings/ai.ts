import {
  aiConnectionInput,
  aiSettingsOutput,
  clearAiInput,
  okOutput,
  saveAiInput,
  testAiOutput,
} from "./ai.schema";
import { testConnection } from "~/server/ai/test-connection";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { describeAiSettings } from "~/server/settings/describe-ai-settings";
import { saveAiSettings, withSavedKey } from "~/server/settings/ai-settings";

/** Which AI the bots use. Administrators only; a saved key is never sent back. */
export const aiSettingsRouter = createTRPCRouter({
  get: adminProcedure
    .output(aiSettingsOutput)
    .query(({ ctx }) => describeAiSettings(ctx.db)),
  test: adminProcedure
    .input(aiConnectionInput)
    .output(testAiOutput)
    .mutation(async ({ ctx, input }) =>
      testConnection(await withSavedKey(ctx.db, input.choice, input.apiKey)),
    ),
  save: adminProcedure
    .input(saveAiInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveAiSettings(
        ctx.db,
        input.slot,
        await withSavedKey(ctx.db, input.choice, input.apiKey),
      );
      return { ok: true } as const;
    }),
  clear: adminProcedure
    .input(clearAiInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveAiSettings(ctx.db, input.slot, null);
      return { ok: true } as const;
    }),
});
