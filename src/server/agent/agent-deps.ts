import "server-only";
import type { BetterMemory } from "@bettermemory/core";
import type { LanguageModel, ToolSet } from "ai";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma/client";
import { currentModel } from "~/server/ai/current-model";
import { db } from "~/server/db";
import { currentDecide } from "~/server/decision/current-decide";
import type { Decide } from "~/server/decision/decide";
import { composioClient } from "~/server/clients/composio";
import {
  acquireBotLock,
  enforceRateLimit,
  type RateLimitPolicy,
} from "~/server/clients/rate-limit";
import { composioSessionConfig } from "~/server/composio/session-config";
import { composioUserId } from "~/server/identity";
import {
  currentTracing,
  type TurnTracing,
} from "~/server/tracing/turn-tracing";
import { createMemory } from "~/server/memory/memory";

/** Everything a turn talks to, so tests can swap in fakes. */
export type AgentDeps = {
  db: PrismaClient;
  model: LanguageModel;
  composioTools: (ownerId: string) => Promise<ToolSet>;
  memory: BetterMemory;
  /** Sorts a message before the main AI reads it; undefined when it is off. */
  decide?: Decide;
  /** Undefined runs the turn untraced. */
  tracing?: TurnTracing;
  enforceRateLimit: (policy: RateLimitPolicy, ownerId: string) => Promise<void>;
  acquireBotLock: (bot: {
    id: string;
    name: string;
  }) => Promise<{ release: () => Promise<void> }>;
};

type LastingDeps = Omit<AgentDeps, "model" | "tracing" | "decide">;
const cache: { deps?: Promise<LastingDeps> } = {};

const buildLastingDeps = async (): Promise<LastingDeps> => ({
  db,
  composioTools: async (ownerId) => {
    if (env.COMPOSIO_API_KEY === undefined) return {};
    const session = await composioClient().create(
      composioUserId(ownerId),
      composioSessionConfig(),
    );
    return session.tools();
  },
  memory: await createMemory(db),
  enforceRateLimit,
  acquireBotLock,
});

/** The model chosen in Settings, Composio when it is set up, Better Memory on Postgres and Redis limits. */
export const defaultAgentDeps = async (): Promise<AgentDeps> => {
  cache.deps ??= buildLastingDeps().catch((error: unknown) => {
    cache.deps = undefined;
    throw error;
  });
  const [lasting, model, tracing, decide] = await Promise.all([
    cache.deps,
    currentModel(db),
    currentTracing(db),
    currentDecide(db),
  ]);
  return { ...lasting, model, tracing, decide };
};
