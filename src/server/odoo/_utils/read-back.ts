import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { isSameValue } from "~/server/odoo/_utils/change-values";
import type { FieldInfo } from "~/server/odoo/_utils/field-info";
import { labelOf } from "~/server/odoo/_utils/value-labels";
import { recordKindOf } from "~/server/odoo/business-areas";
import type { ChangeResult, PreparedChange } from "~/server/odoo/change.schema";

const records = z.array(z.record(z.string(), z.json()));
export type Fields = Record<string, FieldInfo>;

/** The changed fields as Odoo holds them now. */
export const readBack = async (
  client: OdooClient,
  change: PreparedChange,
  ids: number[],
) =>
  records.parse(
    await client.call({
      model: change.model,
      method: "read",
      ids,
      args: {
        fields: [
          "display_name",
          ...Object.keys(change.values),
          ...(change.lines === null
            ? []
            : [recordKindOf(change.model)?.lines?.field ?? "id"]),
        ],
      },
    }),
  );

export const holdsAll = (
  record: Record<string, Json>,
  values: Record<string, Json>,
  fields: Fields,
) =>
  Object.entries(values).every(([name, value]) => {
    const info = fields[name];
    return info !== undefined && isSameValue(value, record[name], info);
  });

/** Compares what Odoo now holds with what the person confirmed. */
export const compare = async (
  client: OdooClient,
  change: PreparedChange,
  ids: number[],
  fields: Fields,
): Promise<ChangeResult> => {
  const now = await readBack(client, change, ids);
  const lineField = recordKindOf(change.model)?.lines?.field;
  const different = await Promise.all(
    now.flatMap((record) =>
      Object.entries(change.values).flatMap(([name, value]) => {
        const info = fields[name];
        if (info === undefined || isSameValue(value, record[name], info))
          return [];
        return [
          (async () => ({
            record: String(record.display_name),
            field: info.string,
            before: await labelOf(client, value, info),
            after: await labelOf(client, record[name], info),
          }))(),
        ];
      }),
    ),
  );
  const lines = lineField === undefined ? undefined : now[0]?.[lineField];
  const wanted = change.lines?.length ?? 0;
  const saved = Array.isArray(lines) ? lines.length : 0;
  return {
    ids,
    checked: true,
    different:
      wanted > 0 && saved !== wanted
        ? [
            ...different,
            {
              record: String(now[0]?.display_name),
              field: "Lines",
              before: String(wanted),
              after: String(saved),
            },
          ]
        : different,
  };
};
