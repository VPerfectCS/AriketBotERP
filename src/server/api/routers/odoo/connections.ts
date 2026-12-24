import {
  addDatabaseInput,
  addDatabaseOutput,
  listDatabasesOutput,
  okOutput,
  removeDatabaseInput,
} from "./connections.schema";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { enforceRateLimit } from "~/server/clients/rate-limit";
import {
  addConnection,
  listConnections,
  removeConnection,
} from "~/server/odoo/connections";

/** The caller's own Odoo databases. Keys go in and never come out. */
export const odooConnectionsRouter = createTRPCRouter({
  list: protectedProcedure
    .output(listDatabasesOutput)
    .query(({ ctx }) => listConnections(ctx.db, ctx.session.user.id)),
  add: protectedProcedure
    .input(addDatabaseInput)
    .output(addDatabaseOutput)
    .mutation(async ({ ctx, input }) => {
      // Each try makes this server call an address the caller chose.
      await enforceRateLimit("odoo-sign-in", ctx.session.user.id);
      return addConnection(ctx.db, ctx.session.user.id, input);
    }),
  remove: protectedProcedure
    .input(removeDatabaseInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await removeConnection(ctx.db, ctx.session.user.id, input.id);
      return { ok: true } as const;
    }),
});
