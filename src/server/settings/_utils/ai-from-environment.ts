import "server-only";
import { env } from "~/env";
import { aiProviders } from "~/server/settings/ai-providers.schema";
import type {
  AiConnection,
  AiSlot,
} from "~/server/settings/ai-settings.schema";

/** The AI named in the .env file, which wins over the settings page; null when the file names none. */
export const fromEnvironment = (slot: AiSlot): AiConnection | null => {
  const [provider, model, apiKey, baseUrl] =
    slot === "main"
      ? [env.AI_PROVIDER, env.AI_MODEL, env.AI_API_KEY, env.AI_BASE_URL]
      : [
          env.AI_FALLBACK_PROVIDER,
          env.AI_FALLBACK_MODEL,
          env.AI_FALLBACK_API_KEY,
          env.AI_FALLBACK_BASE_URL,
        ];
  if (provider === undefined) return null;
  return {
    provider,
    model: model ?? aiProviders[provider].defaultModel,
    baseUrl: provider === "custom" ? (baseUrl ?? null) : null,
    apiKey: apiKey ?? null,
  };
};
