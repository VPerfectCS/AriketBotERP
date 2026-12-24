import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";

import { env } from "~/env";
import { claimFirstAdmin, signupAllowed } from "~/server/accounts/signup";
import { db } from "~/server/db";

// The first account is the administrator; after it signup is closed and the administrator adds people in Settings.
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: { enabled: true, autoSignIn: true },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path !== "/sign-up/email") return;
      const allowed = await signupAllowed(db, String(context.body?.email), {
        open: env.ARIKET_OPEN_SIGNUP,
        adminEmail: env.ARIKET_ADMIN_EMAIL,
      });
      if (!allowed) throw new APIError("FORBIDDEN", { code: "SIGNUP_CLOSED" });
    }),
  },
  databaseHooks: {
    user: { create: { after: (user) => claimFirstAdmin(db, user.id) } },
  },
});
