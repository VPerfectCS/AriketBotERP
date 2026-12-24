import "server-only";
import { z } from "zod";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";

const fieldInfo = z.object({
  type: z.string(),
  string: z.string(),
  readonly: z.boolean().optional(),
  relation: z.string().optional(),
  selection: z.array(z.tuple([z.string(), z.string()])).optional(),
});
export type FieldInfo = z.infer<typeof fieldInfo>;

/** The model's fields as this person's Odoo describes them; differs by version, apps and rights. */
export const readFieldInfo = async (client: OdooClient, model: string) =>
  z.record(z.string(), fieldInfo).parse(
    await client.call({
      model,
      method: "fields_get",
      args: {
        attributes: ["type", "string", "readonly", "relation", "selection"],
      },
    }),
  );
