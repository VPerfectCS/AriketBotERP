import {
  okOutput,
  testTracingOutput,
  tracingInput,
  tracingOutput,
} from "./tracing.schema";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import {
  readTracing,
  saveTracing,
  withSavedTracingKey,
} from "~/server/settings/tracing-settings";
import { testTracing } from "~/server/tracing/test-tracing";

/** Where traces of the bots' work go. Administrators only; a saved key is never sent back. */
export const tracingRouter = createTRPCRouter({
  get: adminProcedure.output(tracingOutput).query(async ({ ctx }) => {
    const { connection, locked } = await readTracing(ctx.db);
    return {
      locked,
      choice: connection,
      hasKey: connection !== null && connection.key !== null,
    };
  }),
  test: adminProcedure
    .input(tracingInput)
    .output(testTracingOutput)
    .mutation(async ({ ctx, input }) =>
      testTracing(await withSavedTracingKey(ctx.db, input.choice, input.key)),
    ),
  save: adminProcedure
    .input(tracingInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveTracing(
        ctx.db,
        await withSavedTracingKey(ctx.db, input.choice, input.key),
      );
      return { ok: true } as const;
    }),
  clear: adminProcedure.output(okOutput).mutation(async ({ ctx }) => {
    await saveTracing(ctx.db, null);
    return { ok: true } as const;
  }),
});
