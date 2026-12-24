import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { enqueueJob } from "~/server/jobs/enqueue-job";
import { nextOccurrence } from "~/server/routines/schedule";

export const nextAlertRun = (
  plan: { hour: number; timezone: string },
  after: Date,
) =>
  nextOccurrence({
    cron: `0 ${plan.hour} * * *`,
    timezone: plan.timezone,
    after,
  });

/** Queues every daily check that is due. The job's key makes a second tick or server queue it only once. */
export const tickAlerts = async (db: PrismaClient, now: Date) => {
  const due = await db.alertPlan.findMany({
    where: { nextRunAt: { lte: now }, kinds: { isEmpty: false } },
    select: { ownerId: true, hour: true, timezone: true, nextRunAt: true },
  });
  for (const plan of due) {
    const dueAt = plan.nextRunAt.toISOString();
    await enqueueJob(db, {
      key: `alerts ${plan.ownerId} ${dueAt}`,
      payload: {
        kind: "alerts",
        message: { ownerId: plan.ownerId, dueAt, asked: false },
      },
    });
    await db.alertPlan.updateMany({
      where: { ownerId: plan.ownerId, nextRunAt: plan.nextRunAt },
      data: { nextRunAt: nextAlertRun(plan, now) },
    });
  }
  return { queued: due.length };
};
