import { readMemoryInput, readMemoryOutput } from "./read.schema";
import { protectedProcedure } from "~/server/api/trpc";
import { MemoryFileNotFoundError } from "~/server/memory/errors";
import { listedMemoryFile } from "~/server/memory/listed-memory-file";
import { createMemoryFiles } from "~/server/memory/memory-files";

/** One memory file's text. */
export const read = protectedProcedure
  .input(readMemoryInput)
  .output(readMemoryOutput)
  .query(async ({ ctx, input }) => {
    const path = await listedMemoryFile(ctx.db, ctx.session.user.id, input);
    const files = await createMemoryFiles(ctx.db);
    const result = await files.read(path);
    if (!result.ok) throw result.error;
    if (!result.value) throw new MemoryFileNotFoundError();
    return { text: result.value.text };
  });
