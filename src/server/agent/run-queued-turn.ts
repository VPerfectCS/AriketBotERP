import "server-only";
import type { UIMessage } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import type { AgentDeps } from "~/server/agent/agent-deps";
import type { MessageMetadata } from "~/server/agent/message-metadata.schema";
import type { RunSource } from "~/server/agent/run-source";
import { runBotTurn } from "~/server/agent/run-bot-turn";
import { log } from "~/server/clients/log";
import { BotBusyError } from "~/server/errors";

const busyRetryWindowMilliseconds = 10 * 60 * 1000;

/**
 * Runs one queued turn (a fired routine or trigger event). The job queue makes sure it is started once; a busy bot
 * throws `retryError`, so the queue tries again, until 10 minutes after `claimedAt`.
 */
export const runQueuedTurn = async (
  turn: {
    botId: string;
    botName: string;
    source: Extract<RunSource, { kind: "routine" | "trigger" }>;
    sourceId: string;
    userMessage: UIMessage<MessageMetadata>;
    claimedAt: Date;
    retryError: () => Error;
    skippedCopy: (botName: string) => string;
  },
  deps: {
    db: PrismaClient;
    agentDeps?: AgentDeps;
    now: Date;
    /** The queued job, kept on the Run so a restart can find what it had done. */
    jobId?: string;
    abortSignal?: AbortSignal;
  },
): Promise<"ran"> => {
  const { source, sourceId } = turn;
  try {
    const started = await runBotTurn(
      {
        botId: turn.botId,
        messages: [turn.userMessage],
        source,
        jobId: deps.jobId,
        abortSignal: deps.abortSignal,
      },
      deps.agentDeps,
    );
    await started.finished;
    return "ran";
  } catch (error) {
    // `runBotTurn` has already recorded a failed Run for every failure except a busy bot.
    if (!(error instanceof BotBusyError)) {
      log.warn(`A ${source.kind} run could not start`, {
        sourceId,
        errorName: error instanceof Error ? error.name : "NonErrorFailure",
      });
      return "ran";
    }
    const late =
      deps.now.getTime() - turn.claimedAt.getTime() >
      busyRetryWindowMilliseconds;
    if (!late) throw turn.retryError();
    // Without a Run the skip would vanish; a failed write throws, so the queue tries again.
    await deps.db.run.create({
      data: {
        botId: turn.botId,
        source: source.kind,
        sourceId,
        jobId: deps.jobId,
        status: "failed",
        error: turn.skippedCopy(turn.botName),
        finishedAt: deps.now,
      },
    });
    return "ran";
  }
};
