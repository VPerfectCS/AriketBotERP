import { removeMemoryInput, removeMemoryOutput } from "./remove.schema";
import { protectedProcedure } from "~/server/api/trpc";
import { listedMemoryFile } from "~/server/memory/listed-memory-file";
import { createMemoryFiles } from "~/server/memory/memory-files";

/** Forgets one memory file, with its search entries. */
export const remove = protectedProcedure
  .input(removeMemoryInput)
  .output(removeMemoryOutput)
  .mutation(async ({ ctx, input }) => {
    const path = await listedMemoryFile(ctx.db, ctx.session.user.id, input);
    const files = await createMemoryFiles(ctx.db);
    const result = await files.delete(path);
    if (!result.ok) throw result.error;
    await ctx.db.bettermemoryIndexEntry.deleteMany({
      where: { filePath: path },
    });
    return { ok: true } as const;
  });
