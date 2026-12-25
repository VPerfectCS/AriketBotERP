import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { type FieldInfo, readFieldInfo } from "~/server/odoo/_utils/field-info";
import { recordKindOf } from "~/server/odoo/business-areas";

export type TypedName = {
  model: string;
  typed: string;
  /** The searched records' own name, not that of a linked record. */
  isOwn: boolean;
};

const nameFields = new Set(["name", "display_name"]);
const operators = z.enum(["=", "in", "like", "ilike", "=like", "=ilike"]);
const term = z.tuple([
  z.string(),
  operators,
  z.union([z.string(), z.array(z.string())]),
]);
// Beside the kinds of records the bot works with: their names already show on those records.
const otherNamedModels = new Set([
  "res.users",
  "crm.stage",
  "project.task.type",
]);
const maxNames = 3;

/** The model whose name `path` compares, for example `partner_id.name` or `order_line.product_id`. */
const namedModel = async (
  client: OdooClient,
  start: { model: string; fields: Record<string, FieldInfo> },
  path: string,
): Promise<string | null> => {
  const [field = "", ...rest] = path.split(".");
  if (nameFields.has(field)) return rest.length === 0 ? start.model : null;
  const relation = start.fields[field]?.relation;
  if (relation === undefined) return null;
  const [next = "display_name"] = rest;
  if (rest.length < 2 && nameFields.has(next)) return relation;
  return namedModel(
    client,
    { model: relation, fields: await readFieldInfo(client, relation) },
    rest.join("."),
  );
};

const termsIn = (domain: Json[]) =>
  domain.flatMap((item) => {
    const { success, data } = term.safeParse(item);
    return success ? [data] : [];
  });

/** A quick look, without Odoo, that spares most searches the lookup of their fields. */
export const mayHoldNames = (domain: Json[]) =>
  termsIn(domain).some(([path]) =>
    /(^|\.)(name|display_name)$|_ids?$/.test(path),
  );

/** The names of records somebody typed that ended up in a search domain. */
export const typedNamesIn = async (
  client: OdooClient,
  start: { model: string; fields: Record<string, FieldInfo> },
  domain: Json[],
): Promise<TypedName[]> => {
  const found = await Promise.all(
    termsIn(domain).map(async ([path, , value]) => {
      const model = await namedModel(client, start, path);
      if (
        model === null ||
        (recordKindOf(model) === undefined && !otherNamedModels.has(model))
      )
        return [];
      return [value].flat().map((typed) => ({
        model,
        typed,
        isOwn: nameFields.has(path),
      }));
    }),
  );
  return found.flat().slice(0, maxNames);
};
