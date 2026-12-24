import {
  decisionInput,
  decisionOutput,
  okOutput,
  testDecisionOutput,
} from "./decision.schema";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import { testDecision } from "~/server/decision/test-decision";
import {
  readDecision,
  saveDecision,
  withSavedDecisionKey,
} from "~/server/settings/decision-settings";

/** The optional model that sorts a question first. Administrators only; a saved key is never sent back. */
export const decisionRouter = createTRPCRouter({
  get: adminProcedure.output(decisionOutput).query(async ({ ctx }) => {
    const { connection, locked } = await readDecision(ctx.db);
    return {
      locked,
      choice: connection,
      hasKey: connection !== null && connection.apiKey !== null,
    };
  }),
  test: adminProcedure
    .input(decisionInput)
    .output(testDecisionOutput)
    .mutation(async ({ ctx, input }) =>
      testDecision(
        await withSavedDecisionKey(ctx.db, input.choice, input.apiKey),
      ),
    ),
  save: adminProcedure
    .input(decisionInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveDecision(
        ctx.db,
        await withSavedDecisionKey(ctx.db, input.choice, input.apiKey),
      );
      return { ok: true } as const;
    }),
  clear: adminProcedure.output(okOutput).mutation(async ({ ctx }) => {
    await saveDecision(ctx.db, null);
    return { ok: true } as const;
  }),
});
