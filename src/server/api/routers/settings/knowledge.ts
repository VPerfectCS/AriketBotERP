import {
  notesOutput,
  okOutput,
  removeNoteInput,
  saveNoteInput,
  saveNoteOutput,
} from "./knowledge.schema";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";
import {
  listNotes,
  removeNote,
  saveNote,
} from "~/server/knowledge/knowledge-notes";

/** Company notes every bot on this server reads. Administrators only. */
export const knowledgeRouter = createTRPCRouter({
  list: adminProcedure
    .output(notesOutput)
    .query(({ ctx }) => listNotes(ctx.db)),
  save: adminProcedure
    .input(saveNoteInput)
    .output(saveNoteOutput)
    .mutation(({ ctx, input }) => saveNote(ctx.db, input)),
  remove: adminProcedure
    .input(removeNoteInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await removeNote(ctx.db, input.id);
      return { ok: true } as const;
    }),
});
