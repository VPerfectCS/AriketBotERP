import "server-only";
import { db } from "~/server/db";
import { enqueueJob } from "~/server/jobs/enqueue-job";
import type { RoutineFiredMessage } from "~/server/routines/routine-fired.schema";

/** Queues a due routine, once per due time. */
export const sendRoutineFired = async (
  message: RoutineFiredMessage,
): Promise<void> => {
  await enqueueJob(db, {
    key: `routine:${message.routineId}:${message.dueAt}`,
    payload: { kind: "routine", message },
  });
};
