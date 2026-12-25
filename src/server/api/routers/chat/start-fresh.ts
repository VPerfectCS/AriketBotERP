import { startFreshInput, startFreshOutput } from "./start-fresh.schema";
import { protectedProcedure } from "~/server/api/trpc";
import { startFresh as startFreshSession } from "~/server/channels/start-fresh";

/** "Start fresh" in the web chat: a new session with the same memory. */
export const startFresh = protectedProcedure
  .input(startFreshInput)
  .output(startFreshOutput)
  .mutation(async ({ ctx, input }) => {
    const { at } = await startFreshSession(ctx.db, {
      ownerId: ctx.session.user.id,
      threadId: input.threadId,
      now: new Date(),
    });
    return { at: at.toISOString() };
  });
