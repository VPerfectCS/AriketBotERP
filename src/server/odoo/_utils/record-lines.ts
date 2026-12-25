import "server-only";
import { z } from "zod";
import { log } from "~/server/clients/log";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { readFieldInfo } from "~/server/odoo/_utils/field-info";

type LineKind = {
  field: string;
  model: string;
  parent: string;
  fields: readonly string[];
  domain: Json[];
};
const amounts = ["price_unit", "discount", "price_subtotal"];
const kinds: Record<string, LineKind> = {
  "sale.order": {
    field: "order_line",
    model: "sale.order.line",
    parent: "order_id",
    fields: ["product_uom_qty", "qty_delivered", "qty_invoiced", ...amounts],
    domain: [["display_type", "=", false]],
  },
  "purchase.order": {
    field: "order_line",
    model: "purchase.order.line",
    parent: "order_id",
    fields: ["product_qty", "qty_received", "qty_invoiced", ...amounts],
    domain: [["display_type", "=", false]],
  },
  "account.move": {
    field: "invoice_line_ids",
    model: "account.move.line",
    parent: "move_id",
    fields: ["quantity", ...amounts],
    // Plain journal entries stay out: they can hold wages.
    domain: [
      ["display_type", "=", "product"],
      ["move_id.move_type", "!=", "entry"],
    ],
  },
};
const recordsWithLines = 3;
const recordsWhenAsked = 10;
const maxLines = 200;
const lineRows = z.array(z.record(z.string(), z.json()));

type Row = Record<string, Json>;

/** Puts the lines of a few orders or invoices on them, so that nobody has to look for each line by itself. */
export const withLines = async (
  client: OdooClient,
  model: string,
  records: Row[],
  asked: readonly string[],
): Promise<{ records: Row[]; linesNote?: string }> => {
  const kind = kinds[model];
  const wanted =
    kind !== undefined && asked.some((name) => name.startsWith(kind.field));
  const most = wanted ? recordsWhenAsked : recordsWithLines;
  if (kind === undefined || records.length === 0) return { records };
  if (records.length > most)
    return wanted
      ? {
          records,
          linesNote: `The lines come with at most ${most} records. Narrow the search to see them.`,
        }
      : { records };
  const { field, parent } = kind;
  try {
    const known = await readFieldInfo(client, kind.model);
    const found = lineRows.parse(
      await client.call({
        model: kind.model,
        method: "search_read",
        args: {
          domain: [
            [parent, "in", records.map(({ id }) => id ?? 0)],
            ...kind.domain,
          ],
          fields: [parent, "product_id", "name", ...kind.fields].filter(
            (name) => name in known,
          ),
          limit: maxLines + 1,
        },
      }),
    );
    const parentOf = (line: Row) => {
      const value = line[parent];
      return Array.isArray(value) ? value[0] : value;
    };
    const lines = found.slice(0, maxLines);
    return {
      records: records.map(({ [field]: _ids, ...record }) => ({
        ...record,
        lines: lines
          .filter((line) => parentOf(line) === record.id)
          .map(({ [parent]: _parent, id: _id, ...line }) => line),
      })),
      ...(found.length > maxLines
        ? { linesNote: `Only the first ${maxLines} lines are here.` }
        : {}),
    };
  } catch (error) {
    // The records themselves are there; somebody without rights to the lines still gets those.
    log.info("Lines could not be read", {
      model: kind.model,
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    return { records, linesNote: "The lines could not be read." };
  }
};
