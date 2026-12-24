import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { withTimeLimit } from "~/server/_utils/with-time-limit";
import { log } from "~/server/clients/log";
import type { Decide, Decision } from "~/server/decision/decide";
import { OdooUnreachableError } from "~/server/clients/odoo/errors";
import { openConnection, listConnections } from "~/server/odoo/connections";
import { odooInstructions } from "~/server/odoo/odoo-instructions";
import { readyQuestionOf } from "~/server/odoo/ready-questions";
import { totalRecords } from "~/server/odoo/read-records";

const lookupMilliseconds = 5_000;

/** Runs the prepared lookup the decision model picked, with the person's own login; null leaves it to the main AI. */
const lookUp = async (
  db: PrismaClient,
  ownerId: string,
  decision: Decision,
  today: string,
) => {
  const ready = readyQuestionOf(decision.ready ?? "");
  if (
    ready === undefined ||
    decision.action !== "read" ||
    decision.database === null
  )
    return null;
  const { about, model, sumField, groupBy } = ready;
  const domain = ready.domain(today);
  try {
    const { client, connection } = await openConnection(
      db,
      ownerId,
      decision.database,
    );
    const result = await withTimeLimit(
      totalRecords(client, {
        model,
        domain,
        sumField,
        groupBy,
      }),
      lookupMilliseconds,
      () => new OdooUnreachableError(connection.name),
    );
    return {
      database: connection.name,
      about,
      model,
      domain,
      sumField,
      result,
    };
  } catch (error) {
    // No rights, no such app or a slow server: the main AI's own tool call then says so properly.
    log.info("A prepared lookup was left to the main AI", {
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    return null;
  }
};

/**
 * The Odoo part of a turn's instructions. With a decision model the question is sorted first: the main AI then gets the
 * details of that area only and, for a plain count or total, the result already looked up.
 */
export const odooBriefing = async (
  db: PrismaClient,
  bot: { id: string; ownerId: string },
  turn: {
    now: Date;
    message: string;
    previous: string | undefined;
    /** Undefined when it is off, or nobody typed this turn's message. */
    decide: Decide | undefined;
  },
) => {
  const connections = await listConnections(db, bot.ownerId);
  if (connections.length === 0) return undefined;
  const decision =
    turn.decide === undefined || turn.message.trim() === ""
      ? null
      : await turn.decide({
          message: turn.message,
          previous: turn.previous,
          databases: connections.map(({ name }) => name),
        });
  const today = turn.now.toISOString().slice(0, 10);
  const found =
    decision === null ? null : await lookUp(db, bot.ownerId, decision, today);
  return odooInstructions(db, bot, {
    now: turn.now,
    connections,
    area: decision?.area ?? null,
    found,
  });
};
