import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { log } from "~/server/clients/log";
import {
  botLockRenewMilliseconds,
  turnMaxDurationSeconds,
} from "~/server/clients/turn-limits";

// A turn has a time limit, so a heartbeat still going after it belongs to a hung turn: it stops and the watchdog steps in.
const maxBeats = Math.ceil(
  (turnMaxDurationSeconds * 1000) / botLockRenewMilliseconds,
);

/** Marks a Run as alive until the returned stop is called. */
export const startRunHeartbeat = (db: PrismaClient, runId: string) => {
  const state = { beats: 0 };
  const timer = setInterval(() => {
    state.beats += 1;
    if (state.beats > maxBeats) return clearInterval(timer);
    void db.run
      .updateMany({
        where: { id: runId, status: "running" },
        data: { heartbeatAt: new Date() },
      })
      .catch(() => log.warn("A run's heartbeat could not be saved", { runId }));
  }, botLockRenewMilliseconds);
  timer.unref();
  return () => clearInterval(timer);
};
