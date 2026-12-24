import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { log } from "~/server/clients/log";
import { encodeMemoryId } from "~/server/memory/_utils/encode-memory-id";

/** Deletes the copy of the memory files Better Memory keeps for one turn, so a forgotten fact is gone everywhere. */
export const dropMemoryCopy = async (
  db: PrismaClient,
  { botId, runId }: { botId: string; runId: string },
) => {
  const path = `users/${encodeMemoryId(botId)}/_sessions/${encodeMemoryId(runId)}.json`;
  try {
    await db.bettermemoryFile.deleteMany({ where: { path } });
  } catch (error) {
    log.warn("A turn's memory copy was not deleted", {
      runId,
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
  }
};
