/** The AI services a bot can run on. Safe for the browser: it holds no key. */
export const aiProviderIds = [
  "meta",
  "openai",
  "deepseek",
  "gemini",
  "anthropic",
  "sarvam",
  "gateway",
  "custom",
] as const;
export type AiProviderId = (typeof aiProviderIds)[number];

export type AiProvider = {
  id: AiProviderId;
  name: string;
  defaultModel: string;
  /** OpenAI-compatible chat address. Null means the provider's own library, or an address the admin enters. */
  baseUrl: string | null;
  /** The files it can read besides text. True where unknown: a refusal is noticed and told to the person. */
  reads: { images: boolean; pdfs: boolean };
};

export const aiProviders: Record<AiProviderId, AiProvider> = {
  meta: {
    id: "meta",
    name: "Meta Muse",
    defaultModel: "muse-ember-1.1",
    baseUrl: "https://api.meta.ai/v1",
    reads: { images: true, pdfs: true },
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-5.4-mini",
    baseUrl: null,
    reads: { images: true, pdfs: true },
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    defaultModel: "deepseek-flash",
    baseUrl: "https://api.deepseek.com/v1",
    reads: { images: true, pdfs: false },
  },
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    defaultModel: "gemini-flash-latest",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    reads: { images: true, pdfs: true },
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    defaultModel: "claude-sonnet-5-6",
    baseUrl: null,
    reads: { images: true, pdfs: true },
  },
  sarvam: {
    id: "sarvam",
    name: "Sarvam",
    defaultModel: "sarvam-105b",
    baseUrl: "https://api.sarvam.ai/v1",
    reads: { images: false, pdfs: false },
  },
  gateway: {
    id: "gateway",
    name: "Vercel AI Gateway",
    defaultModel: "anthropic/claude-sonnet-5.6",
    baseUrl: null,
    reads: { images: true, pdfs: true },
  },
  custom: {
    id: "custom",
    name: "Other (OpenAI-compatible)",
    defaultModel: "",
    baseUrl: null,
    reads: { images: true, pdfs: true },
  },
};
