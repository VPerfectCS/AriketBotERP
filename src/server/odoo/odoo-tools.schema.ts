import { z } from "zod";
import { recordKinds } from "~/server/odoo/business-areas";

const models = recordKinds.map((kind) => kind.model);
const [firstModel = "", ...otherModels] = models;
const writableModels = recordKinds
  .filter((kind) => kind.writable.length > 0)
  .map((kind) => kind.model);
const [firstWritable = "", ...otherWritable] = writableModels;

const database = z
  .string()
  .optional()
  .describe("The linked database's name. Leave out when there is only one.");
const model = z.enum([firstModel, ...otherModels]);
const domain = z
  .string()
  .default("[]")
  .describe(
    'Odoo search domain as JSON, for example [["state","=","sale"],["date_order",">=","2026-04-01"]]. Names: ilike with the whole text as typed, not =. Filter on id only with an id a tool returned. Use [] for all.',
  );
const value = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.number()),
]);
const values = z.record(z.string(), value);

export const odooSearchInput = z.object({
  database,
  model,
  domain,
  fields: z
    .array(z.string())
    .optional()
    .describe("Technical field names. Leave out for the usual ones."),
  order: z.string().optional().describe('For example "amount_total desc".'),
  limit: z.number().int().min(1).max(50).optional(),
});

export const odooTotalInput = z.object({
  database,
  model,
  domain,
  sum_field: z.string().optional().describe("A number field to add up."),
  group_by: z
    .string()
    .optional()
    .describe('One field, or a date with a period: "date_order:month".'),
});

export const odooCheckRightsInput = z.object({
  database,
  model: z.enum([firstWritable, ...otherWritable]),
  operation: z.enum(["create", "update"]),
  ids: z
    .array(z.number().int().positive())
    .max(50)
    .optional()
    .describe("For update: ids of the records, found with odoo_search."),
});

export const odooProposeChangeInput = z.object({
  database,
  model: z.enum([firstWritable, ...otherWritable]),
  operation: z.enum(["create", "update"]),
  ids: z
    .array(z.number())
    .optional()
    .describe("For update: ids you found with odoo_search. Never guess one."),
  values: values.describe(
    "Technical field names and new values. For a linked record give its numeric id.",
  ),
  lines: z
    .array(values)
    .optional()
    .describe("Order lines, only when creating an order."),
});
