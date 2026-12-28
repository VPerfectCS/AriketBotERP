import { z } from "zod";

export const removeMemoryInput = z.object({
  botId: z.string(),
  path: z.string(),
});
/** When the new session began. */
export const removeMemoryOutput = z.object({ at: z.string() });
