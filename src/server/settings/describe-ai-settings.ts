import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import {
  readAiSettings,
  type SlotSettings,
} from "~/server/settings/ai-settings";

/** What the settings page may know: never a key, only whether there is one. */
export const describeAiSettings = async (db: PrismaClient) => {
  const settings = await readAiSettings(db);
  const describe = ({ connection, locked }: SlotSettings) => ({
    locked,
    choice:
      connection === null
        ? null
        : {
            provider: connection.provider,
            model: connection.model,
            baseUrl: connection.baseUrl,
          },
    hasKey: connection !== null && connection.apiKey !== null,
  });
  return {
    main: describe(settings.main),
    fallback: describe(settings.fallback),
  };
};
