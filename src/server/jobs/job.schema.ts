import { z } from "zod";
import { alertsFiredMessage } from "~/server/alerts/alert-fired.schema";
import { routineFiredMessage } from "~/server/routines/routine-fired.schema";
import { triggerFiredMessage } from "~/server/triggers/trigger-fired.schema";

/** What a queued job holds. */
export const jobPayload = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("routine"), message: routineFiredMessage }),
  z.object({ kind: z.literal("alerts"), message: alertsFiredMessage }),
  z.object({ kind: z.literal("trigger"), message: triggerFiredMessage }),
]);

export type JobPayload = z.infer<typeof jobPayload>;
