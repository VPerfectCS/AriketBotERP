import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";
import { aiProviderIds } from "./server/settings/ai-providers.schema.ts";
import { decisionProviderIds } from "./server/settings/decision-providers.schema.ts";
import { speechProviderIds } from "./server/settings/speech-providers.schema.ts";

const serverSchema = {
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error:
      "DATABASE_URL must be a Postgres URL, for example postgres://user:password@localhost:5432/ariketboterp",
  }),
  REDIS_URL: z.url({
    protocol: /^rediss?$/,
    error:
      "REDIS_URL must be a redis:// or rediss:// URL (Upstash: use the TCP URL, not the REST https:// URL), for example rediss://default:password@host:6379",
  }),
  BETTER_AUTH_SECRET: z
    .string({
      error:
        "BETTER_AUTH_SECRET is required, for example the output of `openssl rand -base64 32`",
    })
    .min(32, {
      error:
        "BETTER_AUTH_SECRET must be at least 32 characters, for example the output of `openssl rand -base64 32`",
    }),
  BETTER_AUTH_URL: z.url({
    error:
      "BETTER_AUTH_URL must be the app's public URL, for example http://localhost:3000",
  }),
  // Optional: without it the bot has Odoo, memory and routines, but no other apps.
  COMPOSIO_API_KEY: z.string().min(1).optional(),
  // Encrypts saved API keys. Without it a key derived from BETTER_AUTH_SECRET does.
  ARIKET_SECRET_KEY: z
    .string()
    .min(32, {
      error:
        "ARIKET_SECRET_KEY must be at least 32 characters, for example the output of `openssl rand -base64 32`",
    })
    .optional(),
  // Only this address may create the first account, which becomes the administrator.
  ARIKET_ADMIN_EMAIL: z
    .email({ error: "ARIKET_ADMIN_EMAIL must be an email address" })
    .optional(),
  ARIKET_OPEN_SIGNUP: z.stringbool().default(false),
  // Allows http:// Odoo addresses, for a server on the same private network.
  ARIKET_ALLOW_HTTP_ODOO: z.stringbool().default(false),
  // "off" leaves routines, alerts and crash recovery to another server on the same database.
  ARIKET_WORKER: z.enum(["on", "off"]).default("on"),
  AI_PROVIDER: z.enum(aiProviderIds).optional(),
  AI_MODEL: z.string().min(1).optional(),
  AI_API_KEY: z.string().min(1).optional(),
  AI_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  AI_FALLBACK_PROVIDER: z.enum(aiProviderIds).optional(),
  AI_FALLBACK_MODEL: z.string().min(1).optional(),
  AI_FALLBACK_API_KEY: z.string().min(1).optional(),
  AI_FALLBACK_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  DECISION_PROVIDER: z.enum(decisionProviderIds).optional(),
  DECISION_MODEL: z.string().min(1).optional(),
  DECISION_API_KEY: z.string().min(1).optional(),
  DECISION_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  SPEECH_PROVIDER: z.enum(speechProviderIds).optional(),
  SPEECH_MODEL: z.string().min(1).optional(),
  SPEECH_API_KEY: z.string().min(1).optional(),
  TRACING_SERVICE: z.enum(["langfuse", "langsmith", "other"]).optional(),
  TRACING_ADDRESS: z.url({ protocol: /^https?$/ }).optional(),
  TRACING_ACCOUNT: z.string().optional(),
  TRACING_KEY: z.string().min(1).optional(),
  TRACING_INCLUDE_CONTENT: z.stringbool().default(false),
  VERCEL_URL: z
    .string()
    .regex(/^[^/:]+$/, {
      error:
        "VERCEL_URL must be a bare host name, as Vercel sets it, for example ariketboterp.vercel.app",
    })
    .optional(),
  PHOTON_PROJECT_ID: z.string().min(1).optional(),
  PHOTON_API_KEY: z.string().min(1).optional(),
  PHOTON_WEBHOOK_SECRET: z.string().min(1).optional(),
  COMPOSIO_WEBHOOK_SECRET: z.string().min(1).optional(),
  PORT: z.coerce
    .number({ error: "PORT must be a port number, for example 3000" })
    .int({ error: "PORT must be a port number, for example 3000" })
    .default(3000),
};

// Read in the browser too: the tRPC client logs every call in development.
const sharedSchema = {
  NODE_ENV: z
    .enum(["development", "test", "production"], {
      error: "NODE_ENV must be development, test or production",
    })
    .default("development"),
};

/** @typedef {{ [Key in keyof typeof serverSchema | keyof typeof sharedSchema]?: string | undefined }} RuntimeEnv */

/**
 * @param {RuntimeEnv} runtimeEnv
 * @param {{ skipValidation?: boolean, nextPhase?: string, isServer?: boolean }} [options]
 */
export function createBotstackEnv(runtimeEnv, options = {}) {
  const { skipValidation = false, nextPhase, isServer } = options;
  // CI may skip validation for lint and tests, but a build that skips it would deploy unchecked.
  if (skipValidation && nextPhase === "phase-production-build") {
    throw new Error(
      "SKIP_ENV_VALIDATION is set during next build. Unset it, so a deployed app never runs without validated environment variables.",
    );
  }
  return createEnv({
    server: serverSchema,
    shared: sharedSchema,
    client: {},
    runtimeEnv: {
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      REDIS_URL: runtimeEnv.REDIS_URL,
      BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL,
      COMPOSIO_API_KEY: runtimeEnv.COMPOSIO_API_KEY,
      ARIKET_SECRET_KEY: runtimeEnv.ARIKET_SECRET_KEY,
      ARIKET_ADMIN_EMAIL: runtimeEnv.ARIKET_ADMIN_EMAIL,
      ARIKET_OPEN_SIGNUP: runtimeEnv.ARIKET_OPEN_SIGNUP,
      ARIKET_ALLOW_HTTP_ODOO: runtimeEnv.ARIKET_ALLOW_HTTP_ODOO,
      ARIKET_WORKER: runtimeEnv.ARIKET_WORKER,
      AI_PROVIDER: runtimeEnv.AI_PROVIDER,
      AI_MODEL: runtimeEnv.AI_MODEL,
      AI_API_KEY: runtimeEnv.AI_API_KEY,
      AI_BASE_URL: runtimeEnv.AI_BASE_URL,
      AI_FALLBACK_PROVIDER: runtimeEnv.AI_FALLBACK_PROVIDER,
      AI_FALLBACK_MODEL: runtimeEnv.AI_FALLBACK_MODEL,
      AI_FALLBACK_API_KEY: runtimeEnv.AI_FALLBACK_API_KEY,
      AI_FALLBACK_BASE_URL: runtimeEnv.AI_FALLBACK_BASE_URL,
      DECISION_PROVIDER: runtimeEnv.DECISION_PROVIDER,
      DECISION_MODEL: runtimeEnv.DECISION_MODEL,
      DECISION_API_KEY: runtimeEnv.DECISION_API_KEY,
      DECISION_BASE_URL: runtimeEnv.DECISION_BASE_URL,
      SPEECH_PROVIDER: runtimeEnv.SPEECH_PROVIDER,
      SPEECH_MODEL: runtimeEnv.SPEECH_MODEL,
      SPEECH_API_KEY: runtimeEnv.SPEECH_API_KEY,
      TRACING_SERVICE: runtimeEnv.TRACING_SERVICE,
      TRACING_ADDRESS: runtimeEnv.TRACING_ADDRESS,
      TRACING_ACCOUNT: runtimeEnv.TRACING_ACCOUNT,
      TRACING_KEY: runtimeEnv.TRACING_KEY,
      TRACING_INCLUDE_CONTENT: runtimeEnv.TRACING_INCLUDE_CONTENT,
      VERCEL_URL: runtimeEnv.VERCEL_URL,
      PHOTON_PROJECT_ID: runtimeEnv.PHOTON_PROJECT_ID,
      PHOTON_API_KEY: runtimeEnv.PHOTON_API_KEY,
      PHOTON_WEBHOOK_SECRET: runtimeEnv.PHOTON_WEBHOOK_SECRET,
      COMPOSIO_WEBHOOK_SECRET: runtimeEnv.COMPOSIO_WEBHOOK_SECRET,
      PORT: runtimeEnv.PORT,
      NODE_ENV: runtimeEnv.NODE_ENV,
    },
    skipValidation,
    isServer,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      const problems = issues.map((issue) => issue.message).join("\n");
      throw new Error(`Invalid environment variables:\n${problems}`);
    },
  });
}

// Next inlines only literal process.env.X reads, so the keys are spelled out.
export const env = createBotstackEnv(
  {
    DATABASE_URL: process.env.DATABASE_URL,
    REDIS_URL: process.env.REDIS_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    COMPOSIO_API_KEY: process.env.COMPOSIO_API_KEY,
    ARIKET_SECRET_KEY: process.env.ARIKET_SECRET_KEY,
    ARIKET_ADMIN_EMAIL: process.env.ARIKET_ADMIN_EMAIL,
    ARIKET_OPEN_SIGNUP: process.env.ARIKET_OPEN_SIGNUP,
    ARIKET_ALLOW_HTTP_ODOO: process.env.ARIKET_ALLOW_HTTP_ODOO,
    ARIKET_WORKER: process.env.ARIKET_WORKER,
    AI_PROVIDER: process.env.AI_PROVIDER,
    AI_MODEL: process.env.AI_MODEL,
    AI_API_KEY: process.env.AI_API_KEY,
    AI_BASE_URL: process.env.AI_BASE_URL,
    AI_FALLBACK_PROVIDER: process.env.AI_FALLBACK_PROVIDER,
    AI_FALLBACK_MODEL: process.env.AI_FALLBACK_MODEL,
    AI_FALLBACK_API_KEY: process.env.AI_FALLBACK_API_KEY,
    AI_FALLBACK_BASE_URL: process.env.AI_FALLBACK_BASE_URL,
    DECISION_PROVIDER: process.env.DECISION_PROVIDER,
    DECISION_MODEL: process.env.DECISION_MODEL,
    DECISION_API_KEY: process.env.DECISION_API_KEY,
    DECISION_BASE_URL: process.env.DECISION_BASE_URL,
    SPEECH_PROVIDER: process.env.SPEECH_PROVIDER,
    SPEECH_MODEL: process.env.SPEECH_MODEL,
    SPEECH_API_KEY: process.env.SPEECH_API_KEY,
    TRACING_SERVICE: process.env.TRACING_SERVICE,
    TRACING_ADDRESS: process.env.TRACING_ADDRESS,
    TRACING_ACCOUNT: process.env.TRACING_ACCOUNT,
    TRACING_KEY: process.env.TRACING_KEY,
    TRACING_INCLUDE_CONTENT: process.env.TRACING_INCLUDE_CONTENT,
    VERCEL_URL: process.env.VERCEL_URL,
    PHOTON_PROJECT_ID: process.env.PHOTON_PROJECT_ID,
    PHOTON_API_KEY: process.env.PHOTON_API_KEY,
    PHOTON_WEBHOOK_SECRET: process.env.PHOTON_WEBHOOK_SECRET,
    COMPOSIO_WEBHOOK_SECRET: process.env.COMPOSIO_WEBHOOK_SECRET,
    PORT: process.env.PORT,
    NODE_ENV: process.env.NODE_ENV,
  },
  {
    skipValidation: Boolean(process.env.SKIP_ENV_VALIDATION),
    nextPhase: process.env.NEXT_PHASE,
  },
);
