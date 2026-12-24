import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import type { JobPayload } from "~/server/jobs/job.schema";

/** Saves work for the background worker. Queueing the same `key` again does nothing. */
export const enqueueJob = async (
  db: PrismaClient,
  job: { key: string; payload: JobPayload },
): Promise<void> => {
  await db.job.createMany({
    data: [{ key: job.key, payload: job.payload }],
    skipDuplicates: true,
  });
};
