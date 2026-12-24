import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { endCutOffRun } from "~/server/agent/end-cut-off-run";
import { log } from "~/server/clients/log";
import { maxJobAttempts } from "~/server/jobs/job-limits";

const recoverJob = async (
  db: PrismaClient,
  job: { id: string; attempts: number },
  now: Date,
) => {
  const finish = (status: "done" | "failed", error?: string) =>
    db.job.update({
      where: { id: job.id },
      data: { status, error, finishedAt: now },
    });
  const run = await db.run.findFirst({
    where: { jobId: job.id },
    orderBy: { startedAt: "desc" },
    include: { steps: { select: { tool: true, safeToRepeat: true } } },
  });
  // It ended, and only the job's own record of that was lost.
  if (run !== null && run.status !== "running") return finish("done");

  const mayHaveChanged = run?.steps.some((step) => !step.safeToRepeat) ?? false;
  const tryAgain = !mayHaveChanged && job.attempts < maxJobAttempts;
  if (run !== null) await endCutOffRun(db, { run, tryAgain, now });
  log.warn("A job was cut off by a restart", { jobId: job.id, tryAgain });
  if (!tryAgain)
    return finish("failed", "Cut off by a restart and not repeated.");
  return db.job.update({
    where: { id: job.id },
    data: { status: "queued", runAfter: now },
  });
};

/**
 * Picks up jobs whose worker died. One is run again only if it had not started anything that may have changed
 * something outside this app; otherwise its owner is told, because repeating could do it twice.
 */
export const recoverJobs = async (db: PrismaClient, now: Date) => {
  const dead = await db.job.findMany({
    where: { status: "running", leaseUntil: { lt: now } },
    select: { id: true, attempts: true, leaseToken: true },
  });
  for (const job of dead) {
    // Taking the token stops the old worker, should it still be alive, and any second recovery.
    const { count } = await db.job.updateMany({
      where: { id: job.id, status: "running", leaseToken: job.leaseToken },
      data: {
        leaseToken: crypto.randomUUID(),
        leaseUntil: new Date(now.getTime() + 60_000),
      },
    });
    if (count === 1) await recoverJob(db, job, now);
  }
  return dead.length;
};
