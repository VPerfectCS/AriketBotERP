import { z } from "zod";
import { aiProviderIds } from "~/server/settings/ai-providers.schema";

export const aiChoice = z
  .object({
    provider: z.enum(aiProviderIds),
    model: z.string().trim().min(1).max(120),
    /** Only for `custom`: the service's OpenAI-compatible address. */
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
export type AiChoice = z.infer<typeof aiChoice>;
export type AiConnection = AiChoice & { apiKey: string | null };

export const savedAiConfig = z.object({
  main: aiChoice.nullable(),
  fallback: aiChoice.nullable(),
});

/** `main` answers; `fallback` steps in when it doesn't. */
export const aiSlot = z.enum(["main", "fallback"]);
export type AiSlot = z.infer<typeof aiSlot>;
