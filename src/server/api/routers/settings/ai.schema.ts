import { z } from "zod";
import { aiChoice, aiSlot } from "~/server/settings/ai-settings.schema";

const slotOutput = z.object({
  locked: z.boolean(),
  choice: z
    .object({
      provider: z.string(),
      model: z.string(),
      baseUrl: z.string().nullable(),
    })
    .nullable(),
  hasKey: z.boolean(),
});
export const aiSettingsOutput = z.object({
  main: slotOutput,
  fallback: slotOutput,
});

/** `apiKey` null keeps the key already saved for that service. */
export const aiConnectionInput = z.object({
  choice: aiChoice,
  apiKey: z.string().trim().min(1).max(500).nullable(),
});
export const saveAiInput = aiConnectionInput.extend({ slot: aiSlot });
export const clearAiInput = z.object({ slot: z.literal("fallback") });
export const testAiOutput = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), milliseconds: z.number() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);
export const okOutput = z.object({ ok: z.literal(true) });
