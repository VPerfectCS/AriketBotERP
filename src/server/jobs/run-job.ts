import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { log } from "~/server/clients/log";
import type { ClaimedJob } from "~/server/jobs/claim-jobs";
import { jobPayload, type JobPayload } from "~/server/jobs/job.schema";
import {
  busyRetryMilliseconds,
  jobLeaseMilliseconds,
  jobRenewMilliseconds,
  maxJobAttempts,
  retryDelayMilliseconds,
} from "~/server/jobs/job-limits";
import { RoutineRetryError } from "~/server/routines/errors";
import { TriggerRetryError } from "~/server/triggers/errors";

/** Does one job's work. `abortSignal` fires when this worker no longer holds the job. */
export type JobHandler = (
  payload: JobPayload,
  context: { jobId: string; abortSignal: AbortSignal },
) => Promise<void>;

const keepLease = (db: PrismaClient, job: ClaimedJob) => {
  const lost = new AbortController();
  const timer = setInterval(() => {
    void db.job
      .updateMany({
        where: { id: job.id, status: "running", leaseToken: job.leaseToken },
        data: { leaseUntil: new Date(Date.now() + jobLeaseMilliseconds) },
      })
      .then(({ count }) => {
        if (count === 0) lost.abort();
      })
      .catch(() => log.warn("A job's lease could not be renewed"));
  }, jobRenewMilliseconds);
  timer.unref();
  return { signal: lost.signal, stop: () => clearInterval(timer) };
};

/** Runs a claimed job and saves how it ended. A failure is tried again later, `maxJobAttempts` times in all. */
export const runJob = async (
  db: PrismaClient,
  job: ClaimedJob,
  deps: { handle: JobHandler; now: () => Date },
): Promise<void> => {
  // Only the worker still holding the job may record its end.
  const settle = (data: {
    status: "done" | "failed" | "queued";
    attempts?: number;
    runAfter?: Date;
    error?: string;
  }) =>
    db.job.updateMany({
      where: { id: job.id, leaseToken: job.leaseToken },
      data: {
        ...data,
        leaseToken: null,
        leaseUntil: null,
        finishedAt: data.status === "queued" ? null : deps.now(),
      },
    });
  const later = (milliseconds: number) =>
    new Date(deps.now().getTime() + milliseconds);

  const payload = jobPayload.safeParse(job.payload);
  if (!payload.success) {
    log.error("A job was dropped: its content is malformed", { jobId: job.id });
    await settle({ status: "failed", error: "This job could not be read." });
    return;
  }
  const lease = keepLease(db, job);
  try {
    await deps.handle(payload.data, {
      jobId: job.id,
      abortSignal: lease.signal,
    });
    await settle({ status: "done" });
  } catch (error) {
    const busy =
      error instanceof RoutineRetryError || error instanceof TriggerRetryError;
    if (busy) {
      // Waiting for a busy bot is no failed try.
      await settle({
        status: "queued",
        attempts: job.attempts - 1,
        runAfter: later(busyRetryMilliseconds),
      });
      return;
    }
    log.error("A job failed", {
      jobId: job.id,
      attempts: job.attempts,
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    if (job.attempts >= maxJobAttempts)
      await settle({
        status: "failed",
        error: `This could not be started after ${maxJobAttempts} tries.`,
      });
    else
      await settle({
        status: "queued",
        runAfter: later(retryDelayMilliseconds(job.attempts)),
      });
  } finally {
    lease.stop();
  }
};
