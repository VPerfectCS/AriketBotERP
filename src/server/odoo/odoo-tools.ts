import "server-only";
import { tool } from "ai";
import { z } from "zod";
import type { PrismaClient } from "~/generated/prisma/client";
import type { BotTools } from "~/server/agent/build-tools";
import { proposeChange } from "~/server/odoo/changes";
import { openConnection } from "~/server/odoo/connections";
import { OdooRequestError } from "~/server/odoo/errors";
import {
  odooCheckRightsInput,
  odooProposeChangeInput,
  odooSearchInput,
  odooTotalInput,
} from "~/server/odoo/odoo-tools.schema";
import { checkMayChange, prepareChange } from "~/server/odoo/prepare-change";
import { linesTotal } from "~/server/odoo/_utils/lines-total";
import { searchRecords, totalRecords } from "~/server/odoo/read-records";

const domainJson = z.array(z.json());
const parseDomain = (text: string) => {
  try {
    return domainJson.parse(JSON.parse(text));
  } catch {
    throw new OdooRequestError(
      'The domain must be a JSON list, for example [["state","=","sale"]].',
    );
  }
};

/** The bot's Odoo tools, always with its owner's own login. None of them changes anything in Odoo. */
export const odooTools = ({
  db,
  bot,
  canPropose,
  now,
}: {
  db: PrismaClient;
  bot: { id: string; ownerId: string };
  /** False when nobody is there to confirm: a routine or a trigger only reads. */
  canPropose: boolean;
  now: () => Date;
}): Pick<
  BotTools,
  "odoo_search" | "odoo_total" | "odoo_check_rights" | "odoo_propose_change"
> => ({
  odoo_search: tool({
    description:
      "List Odoo records your owner may see. `total` is the full count; `records` may be only the first ones, so never add them up yourself: use odoo_total. With up to 3 orders or invoices their `lines` (product, quantity, price) come along, so don't look those up again; with up to 10 when you ask for the field order_line or invoice_line_ids.",
    inputSchema: odooSearchInput,
    execute: async ({ database, domain, ...input }) => {
      const { client, connection } = await openConnection(
        db,
        bot.ownerId,
        database,
      );
      const found = await searchRecords(client, {
        ...input,
        domain: parseDomain(domain),
      });
      return { ok: true, database: connection.name, ...found };
    },
  }),
  odoo_total: tool({
    description:
      "Count Odoo records and add up one field, optionally per group. Use this for every how many, how much, top or per month question.",
    inputSchema: odooTotalInput,
    execute: async ({ database, model, domain, sum_field, group_by }) => {
      const { client, connection } = await openConnection(
        db,
        bot.ownerId,
        database,
      );
      const total = await totalRecords(client, {
        model,
        domain: parseDomain(domain),
        sumField: sum_field,
        groupBy: group_by,
      });
      return { ok: true, database: connection.name, ...total };
    },
  }),
  ...(canPropose && {
    odoo_check_rights: tool({
      description:
        "Ask Odoo whether your owner may create or update these records. Use it as soon as they want a change and details are still missing, before you say it is possible or ask anything.",
      inputSchema: odooCheckRightsInput,
      execute: async ({ database, ...request }) => {
        const { client, connection } = await openConnection(
          db,
          bot.ownerId,
          database,
        );
        await checkMayChange(client, request);
        return { ok: true, database: connection.name, allowed: true };
      },
    }),
    odoo_propose_change: tool({
      description:
        "Prepare creating or updating Odoo records. This saves nothing: your owner sees a card with the exact change and confirms or cancels it there. Say it is waiting for them, never that it is done.",
      inputSchema: odooProposeChangeInput,
      execute: async ({ database, ...request }) => {
        const { client, connection } = await openConnection(
          db,
          bot.ownerId,
          database,
        );
        const change = await prepareChange(client, request);
        const untaxed = linesTotal(change.lines);
        const { id } = await proposeChange(db, {
          ownerId: bot.ownerId,
          botId: bot.id,
          connection,
          change,
          now: now(),
        });
        return {
          ok: true,
          changeId: id,
          status: "waiting for your owner to confirm on the card",
          summary: change.rows,
          notes: change.notes,
          ...(untaxed !== null && {
            linesTotal: untaxed,
            linesTotalNote:
              "The exact sum of these lines before tax. If they came from a file, compare it with the total before tax printed there. When the two differ, tell your owner both figures.",
          }),
        };
      },
    }),
  }),
});
