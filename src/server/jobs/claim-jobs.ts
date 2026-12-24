import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { jobLeaseMilliseconds } from "~/server/jobs/job-limits";

export type ClaimedJob = {
  id: string;
  payload: object;
  attempts: number;
  leaseToken: string;
};

/** Takes up to `limit` due jobs. The update repeats the "still queued" check, so two workers never take the same one. */
export const claimJobs = async (
  db: PrismaClient,
  input: { limit: number; now: Date },
): Promise<ClaimedJob[]> => {
  if (input.limit <= 0) return [];
  const due = await db.job.findMany({
    where: { status: "queued", runAfter: { lte: input.now } },
    orderBy: { runAfter: "asc" },
    take: input.limit,
    select: { id: true, payload: true, attempts: true },
  });
  const claims = await Promise.all(
    due.map(async (job) => {
      const leaseToken = crypto.randomUUID();
      const { count } = await db.job.updateMany({
        where: { id: job.id, status: "queued" },
        data: {
          status: "running",
          attempts: { increment: 1 },
          leaseToken,
          leaseUntil: new Date(input.now.getTime() + jobLeaseMilliseconds),
        },
      });
      return count === 1
        ? {
            id: job.id,
            payload: Object(job.payload),
            attempts: job.attempts + 1,
            leaseToken,
          }
        : null;
    }),
  );
  return claims.filter((job) => job !== null);
};
