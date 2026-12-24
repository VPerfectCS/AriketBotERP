import { z } from "zod";

export const tracingServiceIds = ["langfuse", "langsmith", "other"] as const;
export type TracingServiceId = (typeof tracingServiceIds)[number];

export const tracingServices: Record<
  TracingServiceId,
  { name: string; address: string }
> = {
  langfuse: { name: "Langfuse", address: "https://cloud.langfuse.com" },
  langsmith: { name: "LangSmith", address: "https://api.smith.langchain.com" },
  other: { name: "Other (OpenTelemetry)", address: "http://localhost:4318" },
};

export const tracingChoice = z.object({
  service: z.enum(tracingServiceIds),
  address: z.url({
    protocol: /^https?$/,
    error: "Enter the service's address, starting with https://.",
  }),
  /** Langfuse's public key or LangSmith's project; the others need none. */
  account: z.string().trim().max(200),
  /** Off: only names, times, token counts and errors leave this server. */
  includeContent: z.boolean(),
});
export type TracingChoice = z.infer<typeof tracingChoice>;
export type TracingConnection = TracingChoice & { key: string | null };
