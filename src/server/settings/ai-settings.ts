import "server-only";
import { z } from "zod";
import type { PrismaClient } from "~/generated/prisma/client";
import { aiProviders } from "~/server/settings/ai-providers.schema";
import { secretBox } from "~/server/clients/secret-box";
import { fromEnvironment } from "~/server/settings/_utils/ai-from-environment";
import {
  type AiChoice,
  type AiConnection,
  type AiSlot,
  savedAiConfig,
} from "~/server/settings/ai-settings.schema";
import {
  AiKeyMissingError,
  SettingLockedError,
} from "~/server/settings/errors";

const rowId = "app";
const sealedKeys = z.record(z.string(), z.string());

export type SlotSettings = {
  connection: AiConnection | null;
  /** Set by the environment, so the page shows it but can't change it. */
  locked: boolean;
};

// A key belongs to one address: choosing another address must never send it there.
const keyName = (choice: AiChoice) =>
  choice.baseUrl === null
    ? choice.provider
    : `${choice.provider} ${choice.baseUrl}`;
const sealContext = (name: string) => `ai ${name}`;

const readSaved = async (db: PrismaClient) => {
  const row = await db.appSettings.findUnique({ where: { id: rowId } });
  return {
    config: savedAiConfig.parse(row?.config ?? { main: null, fallback: null }),
    keys: sealedKeys.parse(row?.secrets ?? {}),
  };
};

/** The AI in use, with its keys. Server only: the page gets `describeAiSettings`. */
export const readAiSettings = async (
  db: PrismaClient,
): Promise<Record<AiSlot, SlotSettings>> => {
  const { config, keys } = await readSaved(db);
  const settingsOf = (slot: AiSlot): SlotSettings => {
    const fixed = fromEnvironment(slot);
    if (fixed !== null) return { connection: fixed, locked: true };
    const choice = config[slot];
    if (choice === null) return { connection: null, locked: false };
    const name = keyName(choice);
    const sealed = keys[name];
    return {
      connection: {
        ...choice,
        apiKey:
          sealed === undefined
            ? null
            : secretBox().open(sealed, sealContext(name)),
      },
      locked: false,
    };
  };
  return { main: settingsOf("main"), fallback: settingsOf("fallback") };
};

/** The choice with a new key, or with the key already saved for that same address. */
export const withSavedKey = async (
  db: PrismaClient,
  choice: AiChoice,
  newKey: string | null,
): Promise<AiConnection> => {
  if (newKey !== null) return { ...choice, apiKey: newKey };
  const name = keyName(choice);
  const sealed = (await readSaved(db)).keys[name];
  if (sealed !== undefined)
    return { ...choice, apiKey: secretBox().open(sealed, sealContext(name)) };
  // A model on the own server often needs no key; every hosted service does.
  if (choice.provider === "custom") return { ...choice, apiKey: null };
  throw new AiKeyMissingError(aiProviders[choice.provider].name);
};

/** Saves one slot; null switches it off. The key is stored encrypted. */
export const saveAiSettings = async (
  db: PrismaClient,
  slot: AiSlot,
  connection: AiConnection | null,
) => {
  if (fromEnvironment(slot) !== null) throw new SettingLockedError();
  const { config, keys } = await readSaved(db);
  const { apiKey = null, ...choice } = connection ?? {};
  const next = savedAiConfig.parse({
    ...config,
    [slot]: connection === null ? null : choice,
  });
  const chosen = next[slot];
  const name = chosen === null ? null : keyName(chosen);
  const secrets =
    name === null || apiKey === null
      ? keys
      : { ...keys, [name]: secretBox().seal(apiKey, sealContext(name)) };
  await db.appSettings.upsert({
    where: { id: rowId },
    create: { id: rowId, config: next, secrets },
    update: { config: next, secrets },
  });
};
