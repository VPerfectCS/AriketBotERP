import "server-only";

/** A turn may run this long. Each chat route's `maxDuration` equals it. */
export const turnMaxDurationSeconds = 300;

/** An unrenewed bot lock frees its bot this soon, so a crashed turn blocks the bot for a minute at most. */
export const botLockTtlMilliseconds = 60_000;

/** How often a live turn renews its lock; three beats fit in one TTL. */
export const botLockRenewMilliseconds = 20_000;

/** Every turn stops this soon, whatever it is doing, leaving time inside `turnMaxDurationSeconds` to send what it has. */
export const turnDeadlineMilliseconds = turnMaxDurationSeconds * 1000 - 25_000;

/** A `running` Run whose heartbeat is older than this was cut off; heartbeats come every 20 seconds. */
export const runHeartbeatStaleMilliseconds = 120_000;

/** One tool call may take this long. */
export const toolTimeLimitMilliseconds = 60_000;

/** Getting a turn ready (Composio's tools, saving to memory) may take this long. */
export const turnSetupLimitMilliseconds = 30_000;

/** A reply's live stream is forgotten this soon, should its turn die before clearing it. */
export const activeStreamTtlMilliseconds =
  turnMaxDurationSeconds * 1000 + 60_000;
