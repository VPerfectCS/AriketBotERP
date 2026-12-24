import "server-only";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma/client";
import type { OdooConnection } from "~/generated/prisma/client";
import { createOdooClient } from "~/server/clients/odoo/odoo-client";
import { odooOrigin } from "~/server/clients/odoo/odoo-address";
import { signInToOdoo } from "~/server/clients/odoo/odoo-sign-in";
import { secretBox } from "~/server/clients/secret-box";
import { ConflictError, NotFoundError } from "~/server/errors";
import { OdooRequestError } from "~/server/odoo/errors";

const maxConnections = 20;
const sealContext = (ownerId: string) => `odoo ${ownerId}`;

/** Checks the login with Odoo itself, then keeps it for this person only. */
export const addConnection = async (
  db: PrismaClient,
  ownerId: string,
  input: {
    name: string;
    address: string;
    database: string;
    login: string;
    apiKey: string;
  },
) => {
  const mine = await db.odooConnection.findMany({
    where: { ownerId },
    select: { name: true },
  });
  const wanted = input.name.toLowerCase();
  if (mine.some(({ name }) => name.toLowerCase() === wanted))
    throw new ConflictError(
      `You already have a database called ${input.name}.`,
    );
  if (mine.length >= maxConnections)
    throw new ConflictError(`You can link up to ${maxConnections} databases.`);
  const origin = odooOrigin(input.address, {
    allowHttp: env.ARIKET_ALLOW_HTTP_ODOO,
  });
  const { version, uid } = await signInToOdoo({ ...input, origin });
  const { id } = await db.odooConnection.create({
    data: {
      ownerId,
      name: input.name,
      origin,
      database: input.database,
      login: input.login,
      keyCipher: secretBox().seal(input.apiKey, sealContext(ownerId)),
      version,
      uid,
    },
  });
  return { id, version };
};

/** A person's databases as the page and the bot may see them: without keys. */
export const listConnections = (db: PrismaClient, ownerId: string) =>
  db.odooConnection.findMany({
    where: { ownerId },
    select: {
      id: true,
      name: true,
      origin: true,
      database: true,
      login: true,
      version: true,
      uid: true,
    },
    orderBy: { createdAt: "asc" },
  });

export const removeConnection = async (
  db: PrismaClient,
  ownerId: string,
  id: string,
) => {
  // Its changes stay as history; one still waiting for an answer can't be sent any more.
  const [, { count }] = await db.$transaction([
    db.odooChange.updateMany({
      where: { connectionId: id, ownerId, status: "proposed" },
      data: {
        status: "failed",
        error: "This database was removed here before the change was saved.",
        decidedAt: new Date(),
      },
    }),
    db.odooConnection.deleteMany({ where: { id, ownerId } }),
  ]);
  if (count === 0) throw new NotFoundError("database");
};

export const clientFor = (connection: OdooConnection) =>
  createOdooClient({
    origin: connection.origin,
    database: connection.database,
    uid: connection.uid,
    version: connection.version,
    apiKey: secretBox().open(
      connection.keyCipher,
      sealContext(connection.ownerId),
    ),
  });

/** The person's own database by name. With several and no name given, the bot must ask, never guess. */
export const openConnection = async (
  db: PrismaClient,
  ownerId: string,
  name: string | undefined,
) => {
  const mine = await db.odooConnection.findMany({ where: { ownerId } });
  const names = mine.map((connection) => connection.name).join(", ");
  if (mine.length === 0)
    throw new OdooRequestError(
      "No Odoo database is linked yet. Your owner can add one in Settings.",
    );
  const [only] = mine;
  const chosen =
    name === undefined
      ? mine.length === 1
        ? only
        : undefined
      : mine.find(
          (connection) => connection.name.toLowerCase() === name.toLowerCase(),
        );
  if (chosen === undefined)
    throw new OdooRequestError(
      `Say which database: ${names}. If it isn't clear, ask your owner.`,
    );
  return { connection: chosen, client: clientFor(chosen) };
};
