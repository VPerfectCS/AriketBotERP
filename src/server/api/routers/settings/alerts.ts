import { alertsOutput, okOutput, saveAlertsInput } from "./alerts.schema";
import {
  askForCheck,
  readAlertPlan,
  removeAlertPlan,
  saveAlertPlan,
} from "~/server/alerts/alert-settings";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { enforceRateLimit } from "~/server/clients/rate-limit";

/** The caller's own daily check of their Odoo databases. */
export const alertsRouter = createTRPCRouter({
  get: protectedProcedure
    .output(alertsOutput)
    .query(({ ctx }) => readAlertPlan(ctx.db, ctx.session.user.id)),
  save: protectedProcedure
    .input(saveAlertsInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await saveAlertPlan(ctx.db, ctx.session.user.id, input, new Date());
      return { ok: true } as const;
    }),
  clear: protectedProcedure.output(okOutput).mutation(async ({ ctx }) => {
    await removeAlertPlan(ctx.db, ctx.session.user.id);
    return { ok: true } as const;
  }),
  checkNow: protectedProcedure.output(okOutput).mutation(async ({ ctx }) => {
    await enforceRateLimit("alerts-now", ctx.session.user.id);
    await askForCheck(ctx.db, ctx.session.user.id, new Date());
    return { ok: true } as const;
  }),
});
