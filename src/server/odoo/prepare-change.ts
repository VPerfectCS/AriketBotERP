import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { checkValues, recordId } from "~/server/odoo/_utils/change-values";
import { withOwnEmployee } from "~/server/odoo/_utils/own-employee";
import { type FieldInfo, readFieldInfo } from "~/server/odoo/_utils/field-info";
import { labelOf, readNames } from "~/server/odoo/_utils/value-labels";
import { type RecordKind, recordKindOf } from "~/server/odoo/business-areas";
import { requireChangeRights } from "~/server/odoo/change-rights";
import type { PreparedChange } from "~/server/odoo/change.schema";
import { OdooRequestError } from "~/server/odoo/errors";

/** More than this needs a person in Odoo itself: one wrong sentence must not touch a whole database. */
const maxRecordsPerChange = 10;
const maxLines = 30;

type Values = Record<string, Json>;
export type ChangeRequest = {
  model: string;
  operation: "create" | "update";
  ids?: number[];
  values: Values;
  lines?: Values[];
};

const recordRows = z.array(
  z.looseObject({ id: z.number(), display_name: z.string() }),
);

const rowsFor = (
  client: OdooClient,
  record: string,
  values: Values,
  fields: Record<string, FieldInfo>,
  before: Record<string, unknown> | null,
) =>
  Promise.all(
    Object.entries(values).map(async ([name, value]) => {
      const info = fields[name];
      if (info === undefined) throw new OdooRequestError(`No field ${name}.`);
      return {
        record,
        field: info.string,
        before:
          before === null
            ? null
            : await labelOf(client, z.json().parse(before[name]), info),
        after: await labelOf(client, value, info),
      };
    }),
  );

const prepareLines = async (
  client: OdooClient,
  kind: RecordKind,
  fields: Record<string, FieldInfo>,
  lines: Values[] | undefined,
) => {
  if (lines === undefined || lines.length === 0) return null;
  const model = kind.lines && fields[kind.lines.field]?.relation;
  if (kind.lines === undefined || model === undefined)
    throw new OdooRequestError(`${kind.label} has no lines.`);
  if (lines.length > maxLines)
    throw new OdooRequestError(`At most ${maxLines} lines at a time.`);
  if (lines.some(({ product_id: product }) => !product))
    throw new OdooRequestError(
      "Every line needs a product_id. If Odoo has no such product, don't use another one: leave that line out, name it to your owner and offer to create the product first.",
    );
  const { writable } = kind.lines;
  const lineFields = await readFieldInfo(client, model);
  const checked = lines.map((line) => checkValues(line, lineFields, writable));
  const rows = await Promise.all(
    checked.map((line, index) =>
      rowsFor(client, `Line ${index + 1}`, line, lineFields, null),
    ),
  );
  return { checked, rows: rows.flat() };
};

const changeableKind = (model: string, operation: "create" | "update") => {
  const kind = recordKindOf(model);
  if (kind === undefined || kind.writable.length === 0)
    throw new OdooRequestError(
      `The bot can't change ${kind?.label ?? model}. Do it in Odoo.`,
    );
  if (operation === "create" && !kind.canCreate)
    throw new OdooRequestError(`The bot can't create a ${kind.label}.`);
  return kind;
};

/** Odoo 19 crashes on a leave request without its type, and a default type could be the wrong one. */
const requireLeaveType = (
  model: string,
  values: Values,
  fields: Record<string, FieldInfo>,
) => {
  if (model !== "hr.leave") return;
  const [name, types] = fields.holiday_status_id
    ? ["holiday_status_id", "hr.leave.type"]
    : ["work_entry_type_id", "hr.work.entry.type"];
  if (!values[name])
    throw new OdooRequestError(
      `A leave request needs its type: look it up in ${types} and give ${name}. If your owner didn't say which type, ask.`,
    );
};

/** Whether a change is possible at all, before anybody is asked for its details. Throws a sentence that says why not. */
export const checkMayChange = async (
  client: OdooClient,
  request: Pick<ChangeRequest, "model" | "operation" | "ids">,
) => {
  const kind = changeableKind(request.model, request.operation);
  await requireChangeRights(client, {
    ...request,
    ids: request.operation === "update" ? request.ids : [],
  });
  return kind;
};

/** Checks a change completely and describes it, without changing anything in Odoo. */
export const prepareChange = async (
  client: OdooClient,
  request: ChangeRequest,
): Promise<PreparedChange> => {
  const kind = await checkMayChange(client, { ...request, ids: undefined });
  const fields = await readFieldInfo(client, request.model);
  const given =
    request.operation === "create"
      ? await withOwnEmployee(client, kind.model, request.values, fields)
      : request.values;
  const values = checkValues(given, fields, kind.writable);
  const names = Object.keys(values);
  if (names.length === 0 && !request.lines?.length)
    throw new OdooRequestError("Say which values to change.");
  const shared = { model: kind.model, label: kind.label, values };

  if (request.operation === "create") {
    requireLeaveType(kind.model, values, fields);
    const lines = await prepareLines(client, kind, fields, request.lines);
    const main = await rowsFor(
      client,
      `New ${kind.label}`,
      values,
      fields,
      null,
    );
    // Odoo 20 approves a request at once when someone from HR enters it for another person.
    const approvesAtOnce =
      kind.model === "hr.leave" && "employee_id" in request.values;
    return {
      ...shared,
      operation: "create",
      ids: [],
      lines: lines?.checked ?? null,
      before: [],
      rows: [...main, ...(lines?.rows ?? [])],
      notes: approvesAtOnce
        ? ["Entered for a named employee: Odoo may approve it immediately."]
        : [],
    };
  }

  if (request.lines?.length)
    throw new OdooRequestError("Lines can only be given for a new record.");
  const ids = z.array(recordId).min(1).safeParse(request.ids);
  if (!ids.success)
    throw new OdooRequestError("Give the whole-number ids of the records.");
  const unique = [...new Set(ids.data)];
  if (unique.length > maxRecordsPerChange)
    throw new OdooRequestError(
      `That would change ${unique.length} records. The bot changes at most ${maxRecordsPerChange} at a time.`,
    );
  await readNames(client, kind.model, unique);
  await requireChangeRights(client, {
    model: kind.model,
    operation: "update",
    ids: unique,
  });
  const current = recordRows.parse(
    await client.call({
      model: kind.model,
      method: "read",
      ids: unique,
      args: { fields: ["display_name", ...names] },
    }),
  );
  const rows = await Promise.all(
    current.map((record) =>
      rowsFor(client, record.display_name, values, fields, record),
    ),
  );
  return {
    ...shared,
    operation: "update",
    ids: unique,
    lines: null,
    before: current.map((record) => ({
      id: record.id,
      values: Object.fromEntries(
        names.map((name) => [name, z.json().parse(record[name])]),
      ),
    })),
    rows: rows.flat(),
    notes: [],
  };
};
