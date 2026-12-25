import { z } from "zod";

export const speechProviderIds = ["sarvam", "openai", "gemini"] as const;
export type SpeechProviderId = (typeof speechProviderIds)[number];

/** Services that turn speech into text. Safe for the browser: it holds no key. */
export const speechProviders: Record<
  SpeechProviderId,
  {
    name: string;
    defaultModel: string;
    /** The mic stops by itself here. Sarvam refuses anything over 30 seconds. */
    maxSeconds: number;
  }
> = {
  sarvam: { name: "Sarvam", defaultModel: "saaras:v4", maxSeconds: 29 },
  openai: {
    name: "OpenAI",
    defaultModel: "gpt-4o-mini-transcribe",
    maxSeconds: 120,
  },
  gemini: {
    name: "Google Gemini",
    defaultModel: "gemini-flash-latest",
    maxSeconds: 120,
  },
};

export const speechChoice = z.object({
  provider: z.enum(speechProviderIds),
  model: z.string().trim().min(1).max(120),
});
export type SpeechChoice = z.infer<typeof speechChoice>;
export type SpeechConnection = SpeechChoice & { apiKey: string };
