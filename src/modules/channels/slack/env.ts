import "server-only";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

// Empty means the channel is not set up here; the app then leaves it out.
/** @public Read by the module manifest test, which checks it against module.json. */
export const envSchema = {
  COMPOSIO_SLACK_AUTH_CONFIG_ID: z.string().default(""),
};

export const env = createEnv({
  server: envSchema,
  runtimeEnv: {
    COMPOSIO_SLACK_AUTH_CONFIG_ID: process.env.COMPOSIO_SLACK_AUTH_CONFIG_ID,
  },
  skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
  emptyStringAsUndefined: true,
});
