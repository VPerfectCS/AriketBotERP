import "server-only";

/** A worker that stops renewing its job for this long has died; another one takes over. */
export const jobLeaseMilliseconds = 90_000;

export const jobRenewMilliseconds = 20_000;

/** How often one job may be started: after that it is given up, never repeated for ever. */
export const maxJobAttempts = 3;

/** How many jobs one server works on at a time. */
export const jobsAtOnce = 3;

/** How long until a job for a busy bot is tried again. */
export const busyRetryMilliseconds = 30_000;

/** Waits longer after each failed try. */
export const retryDelayMilliseconds = (attempts: number) => attempts * 60_000;

/** Finished jobs are kept this long, for looking back. */
export const finishedJobKeptMilliseconds = 14 * 24 * 60 * 60 * 1000;
