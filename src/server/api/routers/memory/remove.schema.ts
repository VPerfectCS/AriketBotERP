import { z } from "zod";

export const removeMemoryInput = z.object({
  botId: z.string(),
  path: z.string(),
});
export const removeMemoryOutput = z.object({ ok: z.literal(true) });
