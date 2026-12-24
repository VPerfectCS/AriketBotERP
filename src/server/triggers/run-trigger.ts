import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import type { AgentDeps } from "~/server/agent/agent-deps";
import { runQueuedTurn } from "~/server/agent/run-queued-turn";
import { TriggerRetryError } from "~/server/triggers/errors";
import type { TriggerFiredMessage } from "~/server/triggers/trigger-fired.schema";
import { triggerUserMessage } from "~/server/triggers/_utils/trigger-user-message";

/**
 * Runs one queued trigger event (see `runQueuedTurn`); a busy bot is retried until 10 minutes after the event arrived.
 */
export const runTrigger = async (
  message: TriggerFiredMessage,
  deps: {
    db: PrismaClient;
    agentDeps?: AgentDeps;
    now: Date;
    jobId?: string;
    abortSignal?: AbortSignal;
  },
): Promise<"ran" | "skipped"> => {
  const subscription = await deps.db.triggerSubscription.findUnique({
    where: { id: message.subscriptionId },
    include: { bot: { select: { name: true } } },
  });
  if (subscription === null || !subscription.enabled) return "skipped";

  return runQueuedTurn(
    {
      botId: subscription.botId,
      botName: subscription.bot.name,
      source: { kind: "trigger", subscriptionId: subscription.id },
      sourceId: subscription.id,
      userMessage: triggerUserMessage(subscription, message.event),
      claimedAt: new Date(message.receivedAt),
      retryError: () => new TriggerRetryError(),
      skippedCopy: (botName) =>
        `Skipped this event because ${botName} was busy.`,
    },
    deps,
  );
};
