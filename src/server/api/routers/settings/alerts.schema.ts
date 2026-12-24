import { z } from "zod";
import { ChannelId } from "~/generated/prisma/enums";
import { alertKindId } from "~/server/alerts/alert-kinds.schema";

export const saveAlertsInput = z.object({
  kinds: z
    .array(alertKindId)
    .min(1, { error: "Choose at least one thing to check." }),
  hour: z.number().int().min(0).max(23),
  timezone: z.string().min(1).max(64),
  channels: z.array(z.enum(ChannelId)).max(10),
});
export const alertsOutput = saveAlertsInput
  .extend({
    kinds: z.array(alertKindId),
    nextRunAt: z.date(),
    lastRunAt: z.date().nullable(),
  })
  .nullable();
export const okOutput = z.object({ ok: z.literal(true) });
