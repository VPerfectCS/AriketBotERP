import "server-only";
import { z } from "zod";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma/client";
import { secretBox } from "~/server/clients/secret-box";
import {
  decisionChoice,
  type DecisionChoice,
  type DecisionConnection,
  decisionProviders,
} from "~/server/settings/decision-providers.schema";
import {
  AiKeyMissingError,
  SettingLockedError,
} from "~/server/settings/errors";

const rowId = "decision";
const sealedKey = z.object({ key: z.string().optional() });

// The key opens only for the service and address it was entered for.
const sealContext = (choice: DecisionChoice) =>
  `decision ${choice.provider} ${choice.baseUrl ?? ""}`;

const fromEnvironment = (): DecisionConnection | null => {
  const provider = env.DECISION_PROVIDER;
  if (provider === undefined) return null;
  return {
    provider,
    model: env.DECISION_MODEL ?? decisionProviders[provider].defaultModel,
    baseUrl: provider === "custom" ? (env.DECISION_BASE_URL ?? null) : null,
    apiKey: env.DECISION_API_KEY ?? null,
  };
};

/** The decision model with its key; null when it is off. `locked`: set by the .env file. */
export const readDecision = async (
  db: PrismaClient,
): Promise<{ connection: DecisionConnection | null; locked: boolean }> => {
  const fixed = fromEnvironment();
  if (fixed !== null) return { connection: fixed, locked: true };
  const row = await db.appSettings.findUnique({ where: { id: rowId } });
  if (row === null) return { connection: null, locked: false };
  const choice = decisionChoice.parse(row.config);
  const { key } = sealedKey.parse(row.secrets);
  return {
    connection: {
      ...choice,
      apiKey:
        key === undefined ? null : secretBox().open(key, sealContext(choice)),
    },
    locked: false,
  };
};

/** The choice with a new key, or with the one saved for that same service and address. */
export const withSavedDecisionKey = async (
  db: PrismaClient,
  choice: DecisionChoice,
  newKey: string | null,
): Promise<DecisionConnection> => {
  const { connection: saved } = await readDecision(db);
  const same =
    saved !== null &&
    saved.provider === choice.provider &&
    saved.baseUrl === choice.baseUrl;
  const apiKey = newKey ?? (same ? saved.apiKey : null);
  if (apiKey === null && choice.provider !== "custom")
    throw new AiKeyMissingError(decisionProviders[choice.provider].name);
  return { ...choice, apiKey };
};

/** Saves the decision model; null switches it off and forgets its key. */
export const saveDecision = async (
  db: PrismaClient,
  connection: DecisionConnection | null,
) => {
  if (fromEnvironment() !== null) throw new SettingLockedError();
  if (connection === null) {
    await db.appSettings.deleteMany({ where: { id: rowId } });
    return;
  }
  const { apiKey, ...choice } = connection;
  const config = decisionChoice.parse(choice);
  const secrets =
    apiKey === null
      ? {}
      : { key: secretBox().seal(apiKey, sealContext(config)) };
  await db.appSettings.upsert({
    where: { id: rowId },
    create: { id: rowId, config, secrets },
    update: { config, secrets },
  });
};
