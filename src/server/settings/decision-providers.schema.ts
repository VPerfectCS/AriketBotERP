import { z } from "zod";

export const decisionProviderIds = [
  "typesafe",
  "openai",
  "gemini",
  "anthropic",
  "sarvam",
  "meta",
  "deepseek",
  "custom",
] as const;
export type DecisionProviderId = (typeof decisionProviderIds)[number];

/** Services that can sort a question before the main AI reads it. Safe for the browser: it holds no key. */
export const decisionProviders: Record<
  DecisionProviderId,
  { name: string; defaultModel: string }
> = {
  typesafe: { name: "TypeSafe Jev", defaultModel: "jev-latest" },
  openai: { name: "OpenAI", defaultModel: "gpt-6-luna" },
  gemini: { name: "Google Gemini", defaultModel: "gemini-flash-latest" },
  anthropic: { name: "Anthropic Claude", defaultModel: "claude-haiku-5-5" },
  sarvam: { name: "Sarvam", defaultModel: "sarvam-105b" },
  meta: { name: "Meta Muse", defaultModel: "muse-ember-1.1" },
  deepseek: { name: "DeepSeek", defaultModel: "deepseek-flash" },
  custom: { name: "Other (OpenAI-compatible)", defaultModel: "" },
};

export const decisionChoice = z
  .object({
    provider: z.enum(decisionProviderIds),
    model: z.string().trim().min(1).max(120),
    /** Only for `custom`. */
    baseUrl: z.url({ protocol: /^https?$/ }).nullable(),
  })
  .refine(
    (choice) => (choice.provider === "custom") === (choice.baseUrl !== null),
    {
      error:
        "Enter the service's address, for example http://localhost:11434/v1.",
      path: ["baseUrl"],
    },
  );
export type DecisionChoice = z.infer<typeof decisionChoice>;
export type DecisionConnection = DecisionChoice & { apiKey: string | null };
