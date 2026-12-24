import { odooChangesRouter } from "~/server/api/routers/odoo/changes";
import { odooConnectionsRouter } from "~/server/api/routers/odoo/connections";
import { createTRPCRouter } from "~/server/api/trpc";

export const odooRouter = createTRPCRouter({
  changes: odooChangesRouter,
  connections: odooConnectionsRouter,
});
