import { z } from "zod";
import { changeResult, changeRow } from "~/server/odoo/change.schema";

export const changeInput = z.object({ id: z.string().min(1) });
export const changeOutput = z.object({
  id: z.string(),
  status: z.enum([
    "proposed",
    "expired",
    "sending",
    "done",
    "cancelled",
    "failed",
    "unknown",
  ]),
  database: z.object({
    name: z.string(),
    origin: z.string(),
    database: z.string(),
  }),
  label: z.string(),
  operation: z.enum(["create", "update"]),
  rows: z.array(changeRow),
  notes: z.array(z.string()),
  result: changeResult.nullable(),
  error: z.string().nullable(),
});
export type ChangeCardData = z.infer<typeof changeOutput>;
