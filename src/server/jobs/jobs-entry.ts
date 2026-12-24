import "server-only";
import { runAlerts } from "~/server/alerts/run-alerts";
import { tickAlerts } from "~/server/alerts/tick-alerts";
import { db } from "~/server/db";
import type { JobHandler } from "~/server/jobs/run-job";
import { startWorker } from "~/server/jobs/worker";
import { runRoutine } from "~/server/routines/run-routine";
import { tickDueRoutines } from "~/server/routines/routines-entry";
import { runTrigger } from "~/server/triggers/run-trigger";

declare global {
  // Survives dev hot reloads, so a reload does not start a second worker.
  var ariketWorker: ReturnType<typeof startWorker> | undefined;
}

const handle: JobHandler = async (payload, context) => {
  const deps = { db, now: new Date(), ...context };
  if (payload.kind === "routine") await runRoutine(payload.message, deps);
  else if (payload.kind === "alerts") await runAlerts(payload.message, deps);
  else await runTrigger(payload.message, deps);
};

/** Starts this server's background worker, once. */
export const startBackgroundWork = () => {
  globalThis.ariketWorker ??= startWorker({
    db,
    handle,
    tick: tickDueRoutines,
    tickAlerts: () => tickAlerts(db, new Date()),
    now: () => new Date(),
  });
};
