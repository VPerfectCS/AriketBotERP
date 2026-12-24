import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { persistMessages } from "~/server/agent/persist-messages";
import { runHeartbeatStaleMilliseconds } from "~/server/clients/turn-limits";

type CutOffRun = {
  id: string;
  botId: string;
  steps: { tool: string; safeToRepeat: boolean }[];
};

const noteFor = (run: CutOffRun) => {
  const risky = run.steps.filter((step) => !step.safeToRepeat);
  if (risky.length === 0)
    return "I was cut off by a restart before I could finish. Nothing was changed. Please ask again.";
  const tools = [...new Set(risky.map((step) => step.tool))].join(", ");
  return `I was cut off by a restart while using ${tools}. It may already have worked, so I did not repeat it. Please check before you ask again.`;
};

/** Closes a Run whose server died: marks it failed and, unless it is tried again, tells its owner in the chat. */
export const endCutOffRun = async (
  db: PrismaClient,
  input: { run: CutOffRun; tryAgain: boolean; now: Date },
) => {
  const { run, tryAgain, now } = input;
  const note = noteFor(run);
  const { count } = await db.run.updateMany({
    where: { id: run.id, status: "running" },
    data: {
      status: "failed",
      error: tryAgain ? "Cut off by a restart, so it was started again." : note,
      finishedAt: now,
    },
  });
  if (count === 0 || tryAgain) return;
  const thread = await db.thread.findUnique({
    where: { botId: run.botId },
    select: { id: true },
  });
  if (thread === null) return;
  await persistMessages(db, {
    threadId: thread.id,
    channel: null,
    speakerBotId: run.botId,
    messages: [
      {
        id: run.id,
        role: "assistant",
        parts: [{ type: "text", text: note }],
        metadata: { failureNote: true },
      },
    ],
  });
};

/** The watchdog for chat: ends every running Run whose heartbeat stopped. Runs of queued jobs are `recoverJobs`' work. */
export const endCutOffRuns = async (db: PrismaClient, now: Date) => {
  const runs = await db.run.findMany({
    where: {
      status: "running",
      jobId: null,
      heartbeatAt: {
        lt: new Date(now.getTime() - runHeartbeatStaleMilliseconds),
      },
    },
    include: { steps: { select: { tool: true, safeToRepeat: true } } },
  });
  for (const run of runs) await endCutOffRun(db, { run, tryAgain: false, now });
  return runs.length;
};
