import "server-only";
import type { RunStatus } from "~/generated/prisma/enums";
import { runHeartbeatStaleMilliseconds } from "~/server/clients/turn-limits";

/** A Run's status for readers: a `running` Run whose heartbeat stopped was cut off, so it failed, even before the watchdog says so. */
export const effectiveRunStatus = (
  run: { status: RunStatus; heartbeatAt: Date },
  now: Date,
): RunStatus =>
  run.status === "running" &&
  now.getTime() - run.heartbeatAt.getTime() > runHeartbeatStaleMilliseconds
    ? "failed"
    : run.status;
