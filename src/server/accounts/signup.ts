import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";

/** Whether this address may create its own account: the very first one, or anyone when signup is open. */
export const signupAllowed = async (
  db: PrismaClient,
  email: string,
  rules: { open: boolean; adminEmail: string | undefined },
) => {
  const first = await db.user.findFirst({ select: { id: true } });
  if (first !== null) return rules.open;
  return (
    rules.adminEmail === undefined ||
    rules.adminEmail.toLowerCase() === email.trim().toLowerCase()
  );
};

/** Makes a new account the administrator when there is none yet. One statement, so later accounts never qualify. */
export const claimFirstAdmin = async (db: PrismaClient, userId: string) => {
  await db.$executeRaw`UPDATE "user" SET "role" = 'admin' WHERE "id" = ${userId} AND NOT EXISTS (SELECT 1 FROM "user" WHERE "role" = 'admin')`;
};
