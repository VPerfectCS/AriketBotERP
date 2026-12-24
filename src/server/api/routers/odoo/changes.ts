import { changeInput, changeOutput } from "./changes.schema";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { cancelChange, confirmChange, readChange } from "~/server/odoo/changes";

/** The person's answer to a proposed change. The bot has no tool that reaches these. */
export const odooChangesRouter = createTRPCRouter({
  get: protectedProcedure
    .input(changeInput)
    .output(changeOutput)
    .query(({ ctx, input }) =>
      readChange(ctx.db, ctx.session.user.id, input.id, new Date()),
    ),
  confirm: protectedProcedure
    .input(changeInput)
    .output(changeOutput)
    .mutation(async ({ ctx, input }) => {
      const ownerId = ctx.session.user.id;
      await confirmChange(ctx.db, { ownerId, id: input.id, now: new Date() });
      return readChange(ctx.db, ownerId, input.id, new Date());
    }),
  cancel: protectedProcedure
    .input(changeInput)
    .output(changeOutput)
    .mutation(async ({ ctx, input }) => {
      const ownerId = ctx.session.user.id;
      await cancelChange(ctx.db, ownerId, input.id, new Date());
      return readChange(ctx.db, ownerId, input.id, new Date());
    }),
});
