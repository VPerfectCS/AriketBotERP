import {
  addPersonInput,
  addPersonOutput,
  okOutput,
  peopleOutput,
  removePersonInput,
} from "./people.schema";
import { addPerson, listPeople, removePerson } from "~/server/accounts/people";
import { adminProcedure, createTRPCRouter } from "~/server/api/trpc";

/** Who may use this server. Administrators only. */
export const peopleRouter = createTRPCRouter({
  list: adminProcedure
    .output(peopleOutput)
    .query(({ ctx }) => listPeople(ctx.db)),
  add: adminProcedure
    .input(addPersonInput)
    .output(addPersonOutput)
    .mutation(({ ctx, input }) => addPerson(ctx.db, input)),
  remove: adminProcedure
    .input(removePersonInput)
    .output(okOutput)
    .mutation(async ({ ctx, input }) => {
      await removePerson(ctx.db, {
        id: input.id,
        callerId: ctx.session.user.id,
      });
      return { ok: true } as const;
    }),
});
