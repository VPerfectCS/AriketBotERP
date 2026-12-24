import { z } from "zod";
import { tracingChoice } from "~/server/settings/tracing-settings.schema";

export const tracingOutput = z.object({
  locked: z.boolean(),
  choice: tracingChoice.nullable(),
  hasKey: z.boolean(),
});
/** `key` null keeps the key already saved for that service and address. */
export const tracingInput = z.object({
  choice: tracingChoice,
  key: z.string().trim().min(1).max(500).nullable(),
});
export const testTracingOutput = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);
export const okOutput = z.object({ ok: z.literal(true) });
