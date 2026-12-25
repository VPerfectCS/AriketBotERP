import "server-only";
import { z } from "zod";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma/client";
import { secretBox } from "~/server/clients/secret-box";
import {
  AiKeyMissingError,
  SettingLockedError,
} from "~/server/settings/errors";
import {
  speechChoice,
  type SpeechChoice,
  type SpeechConnection,
  speechProviders,
} from "~/server/settings/speech-providers.schema";

const rowId = "speech";
const sealedKey = z.object({ key: z.string() });

// The key opens only for the service it was entered for.
const sealContext = ({ provider }: SpeechChoice) => `speech ${provider}`;

const fromEnvironment = (): SpeechConnection | null => {
  const provider = env.SPEECH_PROVIDER;
  if (provider === undefined) return null;
  if (env.SPEECH_API_KEY === undefined)
    throw new AiKeyMissingError(speechProviders[provider].name);
  return {
    provider,
    model: env.SPEECH_MODEL ?? speechProviders[provider].defaultModel,
    apiKey: env.SPEECH_API_KEY,
  };
};

/** The speech service with its key; null when it is off. `locked`: set by the .env file. */
export const readSpeech = async (
  db: PrismaClient,
): Promise<{ connection: SpeechConnection | null; locked: boolean }> => {
  const fixed = fromEnvironment();
  if (fixed !== null) return { connection: fixed, locked: true };
  const row = await db.appSettings.findUnique({ where: { id: rowId } });
  if (row === null) return { connection: null, locked: false };
  const choice = speechChoice.parse(row.config);
  const { key } = sealedKey.parse(row.secrets);
  return {
    connection: {
      ...choice,
      apiKey: secretBox().open(key, sealContext(choice)),
    },
    locked: false,
  };
};

/** What the chat page needs for its microphone; null when there is none. Trouble here never hides the chat. */
export const readMicrophone = async (db: PrismaClient) => {
  const { connection } = await readSpeech(db).catch(() => ({
    connection: null,
  }));
  if (connection === null) return null;
  const { name, maxSeconds } = speechProviders[connection.provider];
  return { service: name, maxSeconds };
};
export type Microphone = NonNullable<
  Awaited<ReturnType<typeof readMicrophone>>
>;

/** The choice with a new key, or with the one saved for that same service. */
export const withSavedSpeechKey = async (
  db: PrismaClient,
  choice: SpeechChoice,
  newKey: string | null,
): Promise<SpeechConnection> => {
  if (newKey !== null) return { ...choice, apiKey: newKey };
  const { connection: saved } = await readSpeech(db);
  if (saved?.provider !== choice.provider)
    throw new AiKeyMissingError(speechProviders[choice.provider].name);
  return { ...choice, apiKey: saved.apiKey };
};

/** Saves the speech service; null switches it off and forgets its key. */
export const saveSpeech = async (
  db: PrismaClient,
  connection: SpeechConnection | null,
) => {
  if (fromEnvironment() !== null) throw new SettingLockedError();
  if (connection === null) {
    await db.appSettings.deleteMany({ where: { id: rowId } });
    return;
  }
  const { apiKey, ...choice } = connection;
  const config = speechChoice.parse(choice);
  const secrets = { key: secretBox().seal(apiKey, sealContext(config)) };
  await db.appSettings.upsert({
    where: { id: rowId },
    create: { id: rowId, config, secrets },
    update: { config, secrets },
  });
};
