import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import type { FieldInfo } from "~/server/odoo/_utils/field-info";
import { OdooRequestError } from "~/server/odoo/errors";

const named = z.array(z.object({ id: z.number(), display_name: z.string() }));
const empty = "(empty)";

/** The names of linked records, read with the person's rights; throws when one doesn't exist for them. */
export const readNames = async (
  client: OdooClient,
  model: string,
  ids: number[],
) => {
  if (ids.length === 0) return new Map<number, string>();
  const found = named.parse(
    await client.call({
      model,
      method: "search_read",
      args: {
        domain: [["id", "in", ids]],
        fields: ["display_name"],
        limit: ids.length,
      },
    }),
  );
  const names = new Map(found.map((row) => [row.id, row.display_name]));
  const missing = ids.filter((id) => !names.has(id));
  if (missing.length > 0)
    throw new OdooRequestError(
      `No ${model} with id ${missing.join(", ")} that you can access. Search for the right one first.`,
    );
  return names;
};

const linkedIds = (value: Json | undefined): number[] =>
  (Array.isArray(value) ? value : [value]).filter(
    (id) => typeof id === "number",
  );

/** A value the person can read on the confirmation card. Links show Odoo's own name, never one the AI wrote. */
export const labelOf = async (
  client: OdooClient,
  value: Json | undefined,
  info: FieldInfo,
): Promise<string> => {
  if (info.type === "boolean") return value === true ? "Yes" : "No";
  if (value === undefined || value === null || value === false || value === "")
    return empty;
  if (info.type === "many2one" && Array.isArray(value))
    return String(value[1] ?? value[0]);
  if (info.type === "many2one" || info.type === "many2many") {
    const names = await readNames(
      client,
      info.relation ?? "",
      linkedIds(value),
    );
    return [...names.values()].join(", ") || empty;
  }
  if (info.type === "selection")
    return info.selection?.find(([key]) => key === value)?.[1] ?? String(value);
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};
