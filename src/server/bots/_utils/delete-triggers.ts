import "server-only";
import { z } from "zod";
import { composioClient } from "~/server/clients/composio";
import { log } from "~/server/clients/log";
import { TriggerDeleteFailedError } from "~/server/triggers/errors";

const notFoundStatusSchema = z.object({ status: z.literal(404) });

/** Deletes triggers at Composio, which no database cascade reaches. One that is already gone (404) counts as deleted. */
export const deleteTriggers = async (
  triggers: { name: string; composioTriggerId: string }[],
) => {
  for (const trigger of triggers) {
    try {
      await composioClient().triggers.delete(trigger.composioTriggerId);
    } catch (error) {
      if (!notFoundStatusSchema.safeParse(error).success) {
        log.warn("Composio trigger delete failed", {
          operation: "deleteTriggers",
        });
        throw new TriggerDeleteFailedError(trigger.name);
      }
    }
  }
};
