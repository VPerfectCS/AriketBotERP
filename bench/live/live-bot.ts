import { decideWith } from "~/server/decision/decide";
import {
  aiProviderIds,
  aiProviders,
} from "~/server/settings/ai-providers.schema";
import {
  decisionProviderIds,
  decisionProviders,
} from "~/server/settings/decision-providers.schema";
import { createLiveBot } from "./bot";

const keyOf = (provider: string) =>
  process.env[`${provider.toUpperCase()}_API_KEY`] ?? "";
export const mainAi = process.env.BOT_AI ?? "meta";

/** The bot on the AI named by BOT_AI, with the decision model named by DECIDER, if any. */
export const liveBot = (ai = mainAi) => {
  const provider = aiProviderIds.find((id) => id === ai) ?? "meta";
  const decider = decisionProviderIds.find((id) => id === process.env.DECIDER);
  return createLiveBot({
    main: {
      choice: {
        provider,
        model: aiProviders[provider].defaultModel,
        baseUrl: null,
      },
      apiKey: keyOf(provider),
    },
    fallback: null,
    decide:
      decider === undefined
        ? undefined
        : decideWith({
            provider: decider,
            model: decisionProviders[decider].defaultModel,
            baseUrl: null,
            apiKey: keyOf(decider),
          }),
  });
};
