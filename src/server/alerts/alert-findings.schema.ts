import { z } from "zod";
import { alertKindId } from "~/server/alerts/alert-kinds.schema";

/** What one check found in one database. */
const finding = z.object({
  kind: alertKindId,
  count: z.number().int(),
  /** Money still open, one text per currency; empty when the check has no amount. */
  amounts: z.array(z.string()),
  /** The most urgent few, as plain text. */
  examples: z.array(z.string()),
});
export type Finding = z.infer<typeof finding>;

const databaseFindings = z.object({
  database: z.string(),
  /** A sentence when the whole database could not be checked. */
  problem: z.string().nullable(),
  found: z.array(finding),
  /** Checks the person's rights or the installed apps don't allow. */
  notChecked: z.array(alertKindId),
});
export type DatabaseFindings = z.infer<typeof databaseFindings>;

export const savedFindings = z.array(databaseFindings);
