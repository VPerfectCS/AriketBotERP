import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import type { FieldInfo } from "~/server/odoo/_utils/field-info";

const employees = z.array(z.object({ id: z.number() }));

/** Fills in the person's own employee record on a leave request that names nobody: Odoo 20 no longer does it. */
export const withOwnEmployee = async (
  client: OdooClient,
  model: string,
  values: Record<string, Json>,
  fields: Record<string, FieldInfo>,
): Promise<Record<string, Json>> => {
  if (model !== "hr.leave" || "employee_id" in values || !fields.employee_id)
    return values;
  const [own] = employees.parse(
    await client.call({
      model: "hr.employee",
      method: "search_read",
      args: {
        domain: [["user_id", "=", client.uid]],
        fields: ["id"],
        limit: 1,
      },
    }),
  );
  return own === undefined ? values : { employee_id: own.id, ...values };
};
