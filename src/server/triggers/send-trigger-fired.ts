import "server-only";
import { db } from "~/server/db";
import { enqueueJob } from "~/server/jobs/enqueue-job";
import type { TriggerFiredMessage } from "~/server/triggers/trigger-fired.schema";

/** Queues a trigger event, once per webhook delivery. */
export const sendTriggerFired = async (
  message: TriggerFiredMessage,
): Promise<void> => {
  await enqueueJob(db, {
    key: `trigger:${message.webhookId}`,
    payload: { kind: "trigger", message },
  });
};
