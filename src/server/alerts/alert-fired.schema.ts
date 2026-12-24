import { z } from "zod";

/** Sent when a person's daily check is due, or when they ask for one now. */
export const alertsFiredMessage = z.object({
  ownerId: z.string().min(1),
  dueAt: z.iso.datetime(),
  /** Asked for by hand: answer even when nothing changed. */
  asked: z.boolean(),
});
export type AlertsFiredMessage = z.infer<typeof alertsFiredMessage>;
