import { removeMemoryInput, removeMemoryOutput } from "./remove.schema";
import { protectedProcedure } from "~/server/api/trpc";
import { startFreshToForget } from "~/server/channels/start-fresh";
import { listedMemoryFile } from "~/server/memory/listed-memory-file";
import { createMemoryFiles } from "~/server/memory/memory-files";

/** Forgets one memory file, with its search entries, and starts a new session: the chat so far still holds it. */
export const remove = protectedProcedure
  .input(removeMemoryInput)
  .output(removeMemoryOutput)
  .mutation(async ({ ctx, input }) => {
    const ownerId = ctx.session.user.id;
    const path = await listedMemoryFile(ctx.db, ownerId, input);
    const { at } = await startFreshToForget(ctx.db, {
      ownerId,
      botId: input.botId,
      shared: input.path.startsWith("owner/"),
      now: new Date(),
    });
    const files = await createMemoryFiles(ctx.db);
    const result = await files.delete(path);
    if (!result.ok) throw result.error;
    await ctx.db.bettermemoryIndexEntry.deleteMany({
      where: { filePath: path },
    });
    return { at: at.toISOString() };
  });
