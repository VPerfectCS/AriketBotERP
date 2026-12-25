import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { endCutOffRuns } from "~/server/agent/end-cut-off-run";
import { forgetUnsentFiles } from "~/server/files/chat-files";
import { log } from "~/server/clients/log";
import { claimJobs } from "~/server/jobs/claim-jobs";
import {
  finishedJobKeptMilliseconds,
  jobsAtOnce,
} from "~/server/jobs/job-limits";
import { recoverJobs } from "~/server/jobs/recover-jobs";
import { runJob, type JobHandler } from "~/server/jobs/run-job";

type WorkerDeps = {
  db: PrismaClient;
  handle: JobHandler;
  /** Queues the routines that are due. */
  tick: () => Promise<{ queued: number }>;
  /** Queues the daily checks that are due. */
  tickAlerts: () => Promise<{ queued: number }>;
  now: () => Date;
};

// One part failing (the database restarting, say) never stops the others or the worker.
const attempt = async (part: string, work: () => Promise<unknown>) => {
  try {
    await work();
  } catch (error) {
    log.error("The background worker hit a problem and carries on", {
      part,
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
  }
};

/** The worker's housekeeping: pick up what a restart cut off, queue due routines, forget old jobs. */
export const checkUp = async (deps: WorkerDeps) => {
  const now = deps.now();
  await attempt("recover jobs", () => recoverJobs(deps.db, now));
  await attempt("end cut-off runs", () => endCutOffRuns(deps.db, now));
  await attempt("queue routines", deps.tick);
  await attempt("queue alerts", deps.tickAlerts);
  await attempt("forget unsent files", () => forgetUnsentFiles(deps.db, now));
  await attempt("forget old jobs", () =>
    deps.db.job.deleteMany({
      where: {
        status: { in: ["done", "failed"] },
        finishedAt: {
          lt: new Date(now.getTime() - finishedJobKeptMilliseconds),
        },
      },
    }),
  );
};

/** Runs until `stop`: looks for jobs every `pollMilliseconds` and does a check-up every `checkUpMilliseconds`. */
export const startWorker = (
  deps: WorkerDeps,
  timing = { pollMilliseconds: 2000, checkUpMilliseconds: 30_000 },
) => {
  const running = new Set<Promise<void>>();
  const busy = { polling: false, checking: false };

  const poll = async () => {
    if (busy.polling) return;
    busy.polling = true;
    await attempt("take jobs", async () => {
      const jobs = await claimJobs(deps.db, {
        limit: jobsAtOnce - running.size,
        now: deps.now(),
      });
      for (const job of jobs) {
        const work = attempt("run a job", () => runJob(deps.db, job, deps));
        running.add(work);
        void work.finally(() => running.delete(work));
      }
    });
    busy.polling = false;
  };
  const check = async () => {
    if (busy.checking) return;
    busy.checking = true;
    await checkUp(deps);
    busy.checking = false;
  };

  const timers = [
    setInterval(() => void poll(), timing.pollMilliseconds),
    setInterval(() => void check(), timing.checkUpMilliseconds),
  ];
  void check().then(poll);
  return {
    /** Takes no new jobs and waits for the ones under way. */
    stop: async () => {
      timers.forEach(clearInterval);
      await Promise.all(running);
    },
  };
};
