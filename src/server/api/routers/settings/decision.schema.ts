import { z } from "zod";
import { decisionChoice } from "~/server/settings/decision-providers.schema";

export const decisionOutput = z.object({
  locked: z.boolean(),
  choice: decisionChoice.nullable(),
  hasKey: z.boolean(),
});
/** `apiKey` null keeps the key already saved for that service and address. */
export const decisionInput = z.object({
  choice: decisionChoice,
  apiKey: z.string().trim().min(1).max(500).nullable(),
});
export const testDecisionOutput = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), milliseconds: z.number() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);
export const okOutput = z.object({ ok: z.literal(true) });
