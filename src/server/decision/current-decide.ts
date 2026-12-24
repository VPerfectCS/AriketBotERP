import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { log } from "~/server/clients/log";
import { type Decide, decideWith } from "~/server/decision/decide";
import { readDecision } from "~/server/settings/decision-settings";

/** The decision model chosen in Settings; undefined when it is off or its settings can't be read. */
export const currentDecide = async (
  db: PrismaClient,
): Promise<Decide | undefined> => {
  try {
    const { connection } = await readDecision(db);
    return connection === null ? undefined : decideWith(connection);
  } catch (error) {
    log.warn("The decision model is off: its settings could not be used", {
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    return undefined;
  }
};
