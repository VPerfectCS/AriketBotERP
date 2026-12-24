import "server-only";
import type {
  OdooChange,
  OdooConnection,
  PrismaClient,
} from "~/generated/prisma/client";
import { OdooUnknownOutcomeError } from "~/server/clients/odoo/errors";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import {
  BotstackError,
  ConflictError,
  NotFoundError,
  toToolErrorResult,
} from "~/server/errors";
import { applyChange } from "~/server/odoo/apply-change";
import {
  changeResult,
  type PreparedChange,
  preparedChange,
} from "~/server/odoo/change.schema";
import { clientFor } from "~/server/odoo/connections";

const validMilliseconds = 60 * 60 * 1000;
// Longer than a write and its read-back can take: past it, the process that was sending is gone.
const sendingMilliseconds = 3 * 60 * 1000;
const lostSentence =
  "The server stopped while this was being saved, so it may or may not be in Odoo. Check the record there before asking again.";

type ShownStatus = OdooChange["status"] | "expired";

/** The status a person should see: a proposal gets old, and a save that never came back is unknown. */
const shownStatus = (
  row: Pick<OdooChange, "status" | "expiresAt" | "decidedAt">,
  now: Date,
): ShownStatus => {
  if (row.status === "proposed" && row.expiresAt <= now) return "expired";
  const lost =
    row.status === "sending" &&
    row.decidedAt !== null &&
    now.getTime() - row.decidedAt.getTime() > sendingMilliseconds;
  return lost ? "unknown" : row.status;
};

export const proposeChange = (
  db: PrismaClient,
  input: {
    ownerId: string;
    botId: string;
    connection: Pick<OdooConnection, "id" | "name" | "origin" | "database">;
    change: PreparedChange;
    now: Date;
  },
) =>
  db.odooChange.create({
    data: {
      ownerId: input.ownerId,
      botId: input.botId,
      connectionId: input.connection.id,
      databaseName: input.connection.name,
      origin: input.connection.origin,
      database: input.connection.database,
      change: input.change,
      expiresAt: new Date(input.now.getTime() + validMilliseconds),
    },
    select: { id: true },
  });

/** One change for its owner's card, drawn from what was stored and never from the AI's words. */
export const readChange = async (
  db: PrismaClient,
  ownerId: string,
  id: string,
  now: Date,
) => {
  const row = await db.odooChange.findFirst({
    where: { id, ownerId },
  });
  if (row === null) throw new NotFoundError("change");
  const change = preparedChange.parse(row.change);
  const status = shownStatus(row, now);
  return {
    id: row.id,
    status,
    database: {
      name: row.databaseName,
      origin: row.origin,
      database: row.database,
    },
    label: change.label,
    operation: change.operation,
    rows: change.rows,
    notes: change.notes,
    result: row.result === null ? null : changeResult.parse(row.result),
    error: status === "unknown" ? (row.error ?? lostSentence) : row.error,
  };
};

export const cancelChange = async (
  db: PrismaClient,
  ownerId: string,
  id: string,
  now: Date,
) => {
  const { count } = await db.odooChange.updateMany({
    where: { id, ownerId, status: "proposed" },
    data: { status: "cancelled", decidedAt: now },
  });
  if (count === 0) throw new ConflictError("This change was already answered.");
};

/**
 * Sends a change its owner confirmed, exactly once. The row is claimed first, so a double click, a second tab
 * or a restart can never send it again.
 */
export const confirmChange = async (
  db: PrismaClient,
  input: { ownerId: string; id: string; now: Date },
  open: (connection: Parameters<typeof clientFor>[0]) => OdooClient = clientFor,
) => {
  const { ownerId, id, now } = input;
  const { count } = await db.odooChange.updateMany({
    where: { id, ownerId, status: "proposed", expiresAt: { gt: now } },
    data: { status: "sending", decidedAt: now },
  });
  if (count === 0)
    throw new ConflictError(
      "This change was already answered or is too old. Ask again to get a new one.",
    );
  const row = await db.odooChange.findUniqueOrThrow({
    where: { id },
    include: { connection: true },
  });
  try {
    if (row.connection === null) throw new NotFoundError("database");
    const result = await applyChange(
      open(row.connection),
      preparedChange.parse(row.change),
    );
    await db.odooChange.update({
      where: { id },
      data: { status: "done", result },
    });
  } catch (error) {
    // An error of our own after sending proves nothing about Odoo, so only a known refusal counts as "not saved".
    const refused =
      error instanceof BotstackError &&
      !(error instanceof OdooUnknownOutcomeError);
    await db.odooChange.update({
      where: { id },
      data: {
        status: refused ? "failed" : "unknown",
        error: refused
          ? toToolErrorResult(error).message
          : error instanceof OdooUnknownOutcomeError
            ? error.userMessage
            : lostSentence,
      },
    });
  }
};

/** How the last proposals ended, for the bot's instructions, so it never claims an unconfirmed change is saved. */
export const recentChanges = async (
  db: PrismaClient,
  botId: string,
  now: Date,
) => {
  const rows = await db.odooChange.findMany({
    where: { botId },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  return rows.map((row) => {
    const change = preparedChange.parse(row.change);
    const ids =
      row.result === null ? change.ids : changeResult.parse(row.result).ids;
    return {
      database: row.databaseName,
      what: `${change.operation} ${change.model}`,
      ids,
      status: shownStatus(row, now),
      error: row.error,
    };
  });
};
