import "server-only";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

// Empty means the channel is not set up here; the app then leaves it out.
/** @public Read by the module manifest test, which checks it against module.json. */
export const envSchema = {
  PHOTON_TELEGRAM_BOT_USERNAME: z.string().default(""),
};

export const env = createEnv({
  server: envSchema,
  runtimeEnv: {
    PHOTON_TELEGRAM_BOT_USERNAME: process.env.PHOTON_TELEGRAM_BOT_USERNAME,
  },
  skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
  emptyStringAsUndefined: true,
});
