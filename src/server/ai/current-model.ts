import "server-only";
import type { LanguageModel } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import { createModel, withFallback } from "~/server/ai/create-model";
import { readAiSettings } from "~/server/settings/ai-settings";
import { AiNotConfiguredError } from "~/server/settings/errors";

/** The model for a turn, read each time so a change in Settings applies to the next message. */
export const currentModel = async (
  db: PrismaClient,
): Promise<LanguageModel> => {
  const { main, fallback } = await readAiSettings(db);
  if (main.connection === null) throw new AiNotConfiguredError();
  const model = createModel(main.connection);
  return fallback.connection === null
    ? model
    : withFallback(model, createModel(fallback.connection));
};
