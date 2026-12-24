import { z } from "zod";

const values = z.record(z.string(), z.json());

/** One row of the confirmation card. Every text comes from Odoo or from the checked values, none from the AI. */
export const changeRow = z.object({
  record: z.string(),
  field: z.string(),
  before: z.string().nullable(),
  after: z.string(),
});

export const preparedChange = z.object({
  model: z.string(),
  label: z.string(),
  operation: z.enum(["create", "update"]),
  ids: z.array(z.number().int().positive()),
  values,
  lines: z.array(values).nullable(),
  /** The values each record had when the change was prepared; a difference at confirmation stops it. */
  before: z.array(z.object({ id: z.number(), values })),
  rows: z.array(changeRow),
  notes: z.array(z.string()),
});
export type PreparedChange = z.infer<typeof preparedChange>;

export const changeResult = z.object({
  ids: z.array(z.number()),
  /** Fields Odoo saved with another value than the one confirmed. */
  different: z.array(changeRow),
  /** False when Odoo saved it but could not be read afterwards, so the values were not compared. */
  checked: z.boolean(),
});
export type ChangeResult = z.infer<typeof changeResult>;
