import "server-only";
import { alertChecks, type Days } from "~/server/alerts/alert-checks";
import type { DatabaseFindings } from "~/server/alerts/alert-findings.schema";
import type { AlertKindId } from "~/server/alerts/alert-kinds.schema";
import {
  OdooAccessError,
  OdooRefusedError,
} from "~/server/clients/odoo/errors";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import { BotstackError } from "~/server/errors";

/** Runs the chosen checks in one database, one after another so a small Odoo server isn't flooded. */
export const checkDatabase = async (
  database: string,
  open: () => OdooClient,
  kinds: readonly AlertKindId[],
  days: Days,
): Promise<DatabaseFindings> => {
  const result: DatabaseFindings = {
    database,
    problem: null,
    found: [],
    notChecked: [],
  };
  try {
    const client = open();
    for (const kind of kinds) {
      try {
        const finding = await alertChecks[kind](client, days);
        if (finding.count > 0) result.found.push({ kind, ...finding });
      } catch (error) {
        // No rights, or the app isn't installed: the other checks still run, and the person is told.
        if (
          !(error instanceof OdooAccessError) &&
          !(error instanceof OdooRefusedError)
        )
          throw error;
        result.notChecked.push(kind);
      }
    }
    return result;
  } catch (error) {
    if (!(error instanceof BotstackError)) throw error;
    // A half-finished check must not read as "nothing else is wrong".
    return { ...result, problem: error.userMessage };
  }
};
