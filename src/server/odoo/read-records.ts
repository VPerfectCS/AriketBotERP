import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { type FieldInfo, readFieldInfo } from "~/server/odoo/_utils/field-info";
import { withLines } from "~/server/odoo/_utils/record-lines";
import { rankGroups } from "~/server/odoo/_utils/rank-groups";
import { recordKindOf } from "~/server/odoo/business-areas";
import { checkTypedNames } from "~/server/odoo/closest-names";
import { OdooRequestError } from "~/server/odoo/errors";

const maxRecords = 50;
const noFields: Record<string, FieldInfo> = {};
const rows = z.array(z.record(z.string(), z.json()));
// Rights hide records silently, so an empty answer never proves that nothing exists.
const nothingVisible =
  "No matching records that you can access. Others may exist that your Odoo rights hide.";

const kindOrThrow = (model: string) => {
  const kind = recordKindOf(model);
  if (kind === undefined)
    throw new OdooRequestError(`${model} isn't available to the bot.`);
  return kind;
};

/** Lists records with the full count, so a cut list is never taken for the whole. */
export const searchRecords = async (
  client: OdooClient,
  input: {
    model: string;
    domain: Json[];
    fields?: string[];
    order?: string;
    limit?: number;
  },
) => {
  const kind = kindOrThrow(input.model);
  const known = await readFieldInfo(client, input.model);
  const asked = input.fields?.length ? input.fields : kind.fields;
  const fields = asked.filter((name) => name in known);
  const limit = Math.min(Math.max(input.limit ?? 20, 1), maxRecords);
  const [records, total] = await Promise.all([
    client.call({
      model: input.model,
      method: "search_read",
      args: {
        domain: input.domain,
        fields,
        limit,
        ...(input.order === undefined ? {} : { order: input.order }),
      },
    }),
    client.call({
      model: input.model,
      method: "search_count",
      args: { domain: input.domain },
    }),
  ]);
  const found = rows.parse(records);
  const count = z.number().int().parse(total);
  const unknownFields = asked.filter((name) => !(name in known));
  const detailed = await withLines(client, input.model, found, asked);
  const names = await checkTypedNames(client, {
    model: input.model,
    domain: input.domain,
    fields: known,
    foundNames: found.flatMap(({ name, display_name }) =>
      [name, display_name].filter((text) => typeof text === "string"),
    ),
  });
  return {
    total: count,
    shown: found.length,
    ...detailed,
    ...(count === 0 ? { note: nothingVisible } : {}),
    ...names,
    ...(input.fields?.length && unknownFields.length > 0
      ? { unknownFields }
      : {}),
  };
};

const groupLabel = (value: Json | undefined): string => {
  if (Array.isArray(value)) return String(value[1] ?? value[0] ?? "None");
  return value === false || value == null ? "None" : String(value);
};

/** Counts records and adds up one number field, in Odoo, optionally per group. */
export const totalRecords = async (
  client: OdooClient,
  input: {
    model: string;
    domain: Json[];
    sumField?: string;
    groupBy?: string;
  },
) => {
  kindOrThrow(input.model);
  const { model, domain, sumField, groupBy } = input;
  const groups = groupBy === undefined ? [] : [groupBy];
  const names = () =>
    checkTypedNames(client, { model, domain, foundNames: [] });
  // A plain count needs only read rights; grouping some models, employees for one, needs more in Odoo.
  if (sumField === undefined && groupBy === undefined) {
    const count = z
      .number()
      .int()
      .parse(
        await client.call({ model, method: "search_count", args: { domain } }),
      );
    return {
      count,
      ...(count === 0 ? { note: nothingVisible } : {}),
      ...(await names()),
    };
  }
  const modern = client.version >= 19;
  const [grouped, known] = await Promise.all([
    client.call(
      modern
        ? {
            model,
            method: "formatted_read_group",
            args: {
              domain,
              groupby: groups,
              aggregates: [
                "__count",
                ...(sumField === undefined ? [] : [`${sumField}:sum`]),
              ],
            },
          }
        : {
            model,
            method: "read_group",
            args: {
              domain,
              fields: sumField === undefined ? [] : [`${sumField}:sum`],
              groupby: groups,
              lazy: false,
            },
          },
    ),
    groupBy === undefined ? noFields : readFieldInfo(client, model),
  ]);
  const answer = rows.parse(grouped);
  const groupType = known[groupBy?.split(":")[0] ?? ""]?.type ?? "";
  const number = (value: Json | undefined) =>
    typeof value === "number" ? value : 0;
  const lines = answer.map((row) => ({
    group: groupBy === undefined ? "All" : groupLabel(row[groupBy]),
    count: number(row.__count),
    ...(sumField === undefined
      ? {}
      : { sum: number(row[modern ? `${sumField}:sum` : sumField]) }),
  }));
  const count = lines.reduce((sum, line) => sum + line.count, 0);
  return {
    count,
    ...(sumField === undefined
      ? {}
      : { sum: lines.reduce((sum, line) => sum + (line.sum ?? 0), 0) }),
    ...(groupBy === undefined
      ? {}
      : {
          ...rankGroups(lines, ["date", "datetime"].includes(groupType)),
          groupCount: lines.length,
        }),
    ...(count === 0 ? { note: nothingVisible } : {}),
    ...(await names()),
  };
};
