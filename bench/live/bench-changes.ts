import type { Json } from "~/server/clients/odoo/odoo-post";
import { applyChange } from "~/server/odoo/apply-change";
import {
  type ChangeRequest,
  prepareChange,
} from "~/server/odoo/prepare-change";
import { searchRecords } from "~/server/odoo/read-records";
import { clientOf, type Person } from "./bench";

export const firstRecord = async (
  person: Person,
  model: string,
  domain: Json[] = [],
) => {
  const { records } = await searchRecords(await clientOf(person), {
    model,
    domain,
    order: "id",
    limit: 1,
  });
  const id = Number(records[0]?.id);
  if (!(id > 0)) throw new Error(`no ${model} for ${person}`);
  return id;
};

/** Changes one record as `person`, checks Odoo kept it, and puts it back. */
export const changeAndUndo = async (
  person: Person,
  model: string,
  id: number,
  values: ChangeRequest["values"],
) => {
  const client = await clientOf(person);
  const change = await prepareChange(client, {
    model,
    operation: "update",
    ids: [id],
    values,
  });
  const { different } = await applyChange(client, change);
  const undo = await prepareChange(client, {
    model,
    operation: "update",
    ids: [id],
    values: change.before[0]?.values ?? {},
  });
  await applyChange(client, undo);
  return { different, rows: change.rows };
};
