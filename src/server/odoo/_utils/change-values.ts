import "server-only";
import { z } from "zod";
import type { Json } from "~/server/clients/odoo/odoo-post";
import type { FieldInfo } from "~/server/odoo/_utils/field-info";
import { OdooRequestError } from "~/server/odoo/errors";

// A decimal id such as 10.5, or an id sent as text, can empty a link in Odoo without an error.
export const recordId = z.number().int().positive().safe();
const dateText = /^\d{4}-\d{2}-\d{2}$/;
const dateTimeText = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/;

const schemaFor = (info: FieldInfo): z.ZodType<Json> | null => {
  switch (info.type) {
    case "char":
    case "text":
      return z.union([z.string().max(5_000), z.literal(false)]);
    case "integer":
      return z.number().int().safe();
    case "float":
    case "monetary":
      return z.number();
    case "boolean":
      return z.boolean();
    case "date":
      return z.union([z.string().regex(dateText), z.literal(false)]);
    case "datetime":
      return z.union([z.string().regex(dateTimeText), z.literal(false)]);
    case "many2one":
      return z.union([recordId, z.literal(false)]);
    case "many2many":
      return z.array(recordId).max(50);
    case "selection":
      return info.selection === undefined
        ? z.string()
        : z.enum(info.selection.map(([key]) => key));
    default:
      return null;
  }
};

/** Checks each value against the field's own type in this Odoo. Throws a sentence the bot can act on. */
export const checkValues = (
  values: Record<string, Json>,
  fields: Record<string, FieldInfo>,
  writable: readonly string[],
): Record<string, Json> =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => {
      const info = fields[name];
      if (!writable.includes(name) || info === undefined)
        throw new OdooRequestError(
          `The field ${name} can't be changed here. Allowed: ${writable.filter((field) => field in fields).join(", ")}.`,
        );
      const parsed = schemaFor(info)?.safeParse(value);
      if (parsed?.success !== true)
        throw new OdooRequestError(
          `"${info.string}" (${name}) needs a valid ${info.type} value.`,
        );
      return [name, parsed.data];
    }),
  );

/** A value as Odoo's `write` and `create` expect it. */
export const toOdooValue = (value: Json, info: FieldInfo): Json => {
  if (info.type === "many2many") return [[6, 0, value]];
  if (info.type === "datetime" && typeof value === "string")
    return value.replace("T", " ").padEnd(19, ":00");
  return value;
};

const idsOf = (value: Json): Json[] => (Array.isArray(value) ? value : []);

/** Whether a value read back from Odoo is the one that was sent. */
export const isSameValue = (
  sent: Json,
  read: Json | undefined,
  info: FieldInfo,
) => {
  switch (info.type) {
    case "many2one":
      return (Array.isArray(read) ? read[0] : (read ?? false)) === sent;
    case "many2many": {
      const found = new Set(idsOf(read ?? []));
      const wanted = idsOf(sent);
      return (
        found.size === wanted.length && wanted.every((id) => found.has(id))
      );
    }
    case "float":
    case "monetary":
      return (
        typeof read === "number" &&
        typeof sent === "number" &&
        Math.abs(read - sent) < 0.01
      );
    case "char":
    case "text":
      return (
        (read || "") === (typeof sent === "string" ? sent.trim() : "") ||
        (read || "") === (sent || "")
      );
    case "datetime":
      return (read || false) === toOdooValue(sent, info);
    default:
      return (read ?? false) === sent;
  }
};
