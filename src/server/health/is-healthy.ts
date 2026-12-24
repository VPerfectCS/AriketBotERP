import "server-only";
import { withTimeLimit } from "~/server/_utils/with-time-limit";
import { redis } from "~/server/clients/redis";
import { db } from "~/server/db";

const limitMilliseconds = 5_000;

/** Whether the app reaches its database and Redis. */
export const isHealthy = async () => {
  try {
    await withTimeLimit(
      Promise.all([db.$queryRaw`SELECT 1`, redis.pTTL("health")]),
      limitMilliseconds,
      () => new Error("health check timed out"),
    );
    return true;
  } catch {
    return false;
  }
};
