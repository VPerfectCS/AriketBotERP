import { z } from "zod";

export const saveNoteInput = z.object({
  /** Null adds a note. */
  id: z.string().min(1).nullable(),
  title: z
    .string()
    .trim()
    .min(1, { error: "Give the note a title." })
    .max(80, { error: "Keep the title under 80 characters." }),
  text: z
    .string()
    .trim()
    .min(1, { error: "Write the note." })
    .max(20_000, { error: "Keep a note under 20,000 characters." }),
});
export const saveNoteOutput = z.object({ id: z.string() });
export const notesOutput = z.array(
  z.object({ id: z.string(), title: z.string(), text: z.string() }),
);
export const removeNoteInput = z.object({ id: z.string().min(1) });
export const okOutput = z.object({ ok: z.literal(true) });
