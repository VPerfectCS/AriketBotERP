import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { auth } from "~/server/better-auth";
import { deleteTriggers } from "~/server/bots/_utils/delete-triggers";
import {
  deleteBotMemory,
  deleteOwnerMemory,
} from "~/server/memory/delete-memory";
import { ConflictError, NotFoundError } from "~/server/errors";

export const listPeople = (db: PrismaClient) =>
  db.user.findMany({
    select: { id: true, name: true, email: true, role: true },
    orderBy: { createdAt: "asc" },
  });

/** Read from the database each time, so a role taken away stops working at once. */
export const isAdmin = async (db: PrismaClient, userId: string) =>
  (
    await db.user.findUnique({
      where: { id: userId },
      select: { role: true },
    })
  )?.role === "admin";

/** Creates an account with a first password, which the administrator hands over in person. */
export const addPerson = async (
  db: PrismaClient,
  input: { name: string; email: string; password: string },
) => {
  const email = input.email.toLowerCase();
  if ((await db.user.findUnique({ where: { email } })) !== null)
    throw new ConflictError("There's already an account with that email.");
  const { internalAdapter, password } = await auth.$context;
  const hash = await password.hash(input.password);
  const user = await internalAdapter.createUser(
    { name: input.name, email, emailVerified: false },
    { method: "email" },
  );
  await internalAdapter.linkAccount({
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password: hash,
  });
  return { id: user.id };
};

/** Deletes an account with its bots, their triggers and memory, chats and Odoo keys. An administrator can't delete their own. */
export const removePerson = async (
  db: PrismaClient,
  input: { id: string; callerId: string },
) => {
  if (input.id === input.callerId)
    throw new ConflictError("You can't remove your own account.");
  const person = await db.user.findUnique({
    where: { id: input.id },
    select: {
      bots: {
        select: {
          id: true,
          triggerSubscriptions: {
            select: { name: true, composioTriggerId: true },
          },
        },
      },
    },
  });
  if (person === null) throw new NotFoundError("person");
  await deleteTriggers(person.bots.flatMap((bot) => bot.triggerSubscriptions));
  await db.$transaction([
    db.user.deleteMany({ where: { id: input.id } }),
    ...person.bots.flatMap((bot) => deleteBotMemory(db, bot.id)),
    ...deleteOwnerMemory(db, input.id),
  ]);
};
