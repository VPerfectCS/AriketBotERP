import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import type { AgentDeps } from "~/server/agent/agent-deps";
import { runQueuedTurn } from "~/server/agent/run-queued-turn";
import { routineUserMessage } from "~/server/routines/_utils/routine-user-message";
import { RoutineRetryError } from "~/server/routines/errors";
import type { RoutineFiredMessage } from "~/server/routines/routine-fired.schema";

/**
 * Runs one fired routine (see `runQueuedTurn`); a busy bot is retried until 10 minutes after the tick claimed it.
 */
export const runRoutine = async (
  message: RoutineFiredMessage,
  deps: {
    db: PrismaClient;
    agentDeps?: AgentDeps;
    now: Date;
    jobId?: string;
    abortSignal?: AbortSignal;
  },
): Promise<"ran" | "skipped"> => {
  const routine = await deps.db.routine.findUnique({
    where: { id: message.routineId },
    include: { bot: { select: { name: true } } },
  });
  if (routine === null || !routine.enabled) return "skipped";

  // Measured from the claim, not `dueAt`: after downtime the tick can come long after `dueAt`.
  return runQueuedTurn(
    {
      botId: routine.botId,
      botName: routine.bot.name,
      source: { kind: "routine", routineId: routine.id },
      sourceId: routine.id,
      userMessage: routineUserMessage(routine),
      claimedAt: new Date(message.claimedAt),
      retryError: () => new RoutineRetryError(),
      skippedCopy: (botName) => `Skipped this run because ${botName} was busy.`,
    },
    deps,
  );
};
