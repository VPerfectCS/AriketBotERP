import "server-only";
import { z } from "zod";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma/client";
import { secretBox } from "~/server/clients/secret-box";
import {
  SettingLockedError,
  TracingKeyMissingError,
} from "~/server/settings/errors";
import {
  tracingChoice,
  type TracingChoice,
  type TracingConnection,
  tracingServices,
} from "~/server/settings/tracing-settings.schema";

const rowId = "tracing";
const sealedKey = z.object({ key: z.string().optional() });

// The key opens only for the service and address it was entered for.
const sealContext = (choice: TracingChoice) =>
  `tracing ${choice.service} ${choice.address}`;

const fromEnvironment = (): TracingConnection | null => {
  const service = env.TRACING_SERVICE;
  if (service === undefined) return null;
  return {
    service,
    address: env.TRACING_ADDRESS ?? tracingServices[service].address,
    account: env.TRACING_ACCOUNT ?? "",
    includeContent: env.TRACING_INCLUDE_CONTENT,
    key: env.TRACING_KEY ?? null,
  };
};

/** Where traces go, with the key; null when tracing is off. `locked`: set by the .env file. */
export const readTracing = async (
  db: PrismaClient,
): Promise<{ connection: TracingConnection | null; locked: boolean }> => {
  const fixed = fromEnvironment();
  if (fixed !== null) return { connection: fixed, locked: true };
  const row = await db.appSettings.findUnique({ where: { id: rowId } });
  if (row === null) return { connection: null, locked: false };
  const choice = tracingChoice.parse(row.config);
  const { key } = sealedKey.parse(row.secrets);
  return {
    connection: {
      ...choice,
      key:
        key === undefined ? null : secretBox().open(key, sealContext(choice)),
    },
    locked: false,
  };
};

/** The choice with a new key, or with the one saved for that same service and address. */
export const withSavedTracingKey = async (
  db: PrismaClient,
  choice: TracingChoice,
  newKey: string | null,
): Promise<TracingConnection> => {
  const { connection: saved } = await readTracing(db);
  const same =
    saved !== null &&
    saved.service === choice.service &&
    saved.address === choice.address;
  const key = newKey ?? (same ? saved.key : null);
  if (key === null && choice.service !== "other")
    throw new TracingKeyMissingError(tracingServices[choice.service].name);
  return { ...choice, key };
};

/** Saves where traces go; null switches tracing off and forgets the key. */
export const saveTracing = async (
  db: PrismaClient,
  connection: TracingConnection | null,
) => {
  if (fromEnvironment() !== null) throw new SettingLockedError();
  if (connection === null) {
    await db.appSettings.deleteMany({ where: { id: rowId } });
    return;
  }
  const { key, ...choice } = connection;
  const config = tracingChoice.parse(choice);
  const secrets =
    key === null ? {} : { key: secretBox().seal(key, sealContext(config)) };
  await db.appSettings.upsert({
    where: { id: rowId },
    create: { id: rowId, config, secrets },
    update: { config, secrets },
  });
};
