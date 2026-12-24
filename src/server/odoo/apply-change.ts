import "server-only";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { OdooUnknownOutcomeError } from "~/server/clients/odoo/errors";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { isSameValue, toOdooValue } from "~/server/odoo/_utils/change-values";
import { type FieldInfo, readFieldInfo } from "~/server/odoo/_utils/field-info";
import { labelOf } from "~/server/odoo/_utils/value-labels";
import { recordKindOf } from "~/server/odoo/business-areas";
import type { ChangeResult, PreparedChange } from "~/server/odoo/change.schema";
import { OdooRecordChangedError, OdooRequestError } from "~/server/odoo/errors";

const records = z.array(z.record(z.string(), z.json()));
type Fields = Record<string, FieldInfo>;

const readBack = async (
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

const holdsAll = (
  record: Record<string, Json>,
  values: Record<string, Json>,
  fields: Fields,
) =>
  Object.entries(values).every(([name, value]) => {
    const info = fields[name];
    return info !== undefined && isSameValue(value, record[name], info);
  });

/** Compares what Odoo now holds with what the person confirmed. */
const compare = async (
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

const odooValues = (values: Record<string, Json>, fields: Fields) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => {
      const info = fields[name];
      if (info === undefined)
        throw new OdooRequestError(`The field ${name} is no longer available.`);
      return [name, toOdooValue(value, info)];
    }),
  );

const update = async (
  client: OdooClient,
  change: PreparedChange,
  fields: Fields,
) => {
  const now = await readBack(client, change, change.ids);
  const unchanged = change.before.every(({ id, values }) => {
    const record = now.find((row) => row.id === id);
    return Object.entries(values).every(([name, value]) =>
      isDeepStrictEqual(record?.[name], value),
    );
  });
  if (!unchanged || now.length !== change.ids.length)
    throw new OdooRecordChangedError();
  try {
    await client.call({
      model: change.model,
      method: "write",
      ids: change.ids,
      args: { vals: odooValues(change.values, fields) },
      isWrite: true,
    });
  } catch (error) {
    if (!(error instanceof OdooUnknownOutcomeError)) throw error;
    // No answer came back: Odoo itself says whether the change is there. It is not sent again.
    const after = await readBack(client, change, change.ids);
    if (!after.every((record) => holdsAll(record, change.values, fields)))
      throw error;
  }
  return change.ids;
};

const create = async (
  client: OdooClient,
  change: PreparedChange,
  fields: Fields,
) => {
  const line = recordKindOf(change.model)?.lines;
  const lineModel = line && fields[line.field]?.relation;
  const lineFields =
    change.lines === null || lineModel === undefined
      ? {}
      : await readFieldInfo(client, lineModel);
  const created = await client.call({
    model: change.model,
    method: "create",
    args: {
      vals_list: [
        {
          ...odooValues(change.values, fields),
          ...(change.lines === null || line === undefined
            ? {}
            : {
                [line.field]: change.lines.map((values) => [
                  0,
                  0,
                  odooValues(values, lineFields),
                ]),
              }),
        },
      ],
    },
    isWrite: true,
  });
  return z.array(z.number().int().positive()).length(1).parse(created);
};

/** Runs a change the person confirmed, once, then reads it back from Odoo. */
export const applyChange = async (
  client: OdooClient,
  change: PreparedChange,
): Promise<ChangeResult> => {
  const fields = await readFieldInfo(client, change.model);
  const ids =
    change.operation === "update"
      ? await update(client, change, fields)
      : await create(client, change, fields);
  return compare(client, change, ids, fields);
};
