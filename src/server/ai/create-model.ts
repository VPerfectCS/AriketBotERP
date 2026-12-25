import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createGateway, wrapLanguageModel } from "ai";
import { readableFiles } from "~/server/ai/_utils/readable-files";
import { autoToolChoice } from "~/server/ai/_utils/auto-tool-choice";
import { withoutRecursion } from "~/server/ai/_utils/without-recursion";
import { aiProviders } from "~/server/settings/ai-providers.schema";
import { log } from "~/server/clients/log";
import type { AiConnection } from "~/server/settings/ai-settings.schema";
import { AiNotConfiguredError } from "~/server/settings/errors";

const plainModel = (connection: AiConnection) => {
  const { provider, model, baseUrl } = connection;
  const apiKey = connection.apiKey ?? "";
  if (provider === "openai") return createOpenAI({ apiKey })(model);
  if (provider === "anthropic") return createAnthropic({ apiKey })(model);
  if (provider === "gateway") return createGateway({ apiKey })(model);
  const address = aiProviders[provider].baseUrl ?? baseUrl;
  if (address === null) throw new AiNotConfiguredError();
  return wrapLanguageModel({
    model: createOpenAICompatible({
      name: provider,
      baseURL: address,
      ...(apiKey === "" ? {} : { apiKey }),
      includeUsage: true,
    }).chatModel(model),
    middleware: {
      specificationVersion: "v4",
      transformParams: async ({ params: given }) => {
        const params = provider === "meta" ? autoToolChoice(given) : given;
        return {
          ...params,
          tools: params.tools?.map((item) =>
            item.type === "function"
              ? { ...item, inputSchema: withoutRecursion(item.inputSchema) }
              : item,
          ),
        };
      },
    },
  });
};

/** The AI SDK model for one saved choice. Files it can't read become a note that says so. */
export const createModel = (connection: AiConnection) =>
  wrapLanguageModel({
    model: plainModel(connection),
    middleware: readableFiles(aiProviders[connection.provider].reads),
  });
export type ChatModel = ReturnType<typeof createModel>;

const firstAnswerMilliseconds = 45_000;

/**
 * `main`, with `fallback` stepping in when main refuses the call or stays silent. Only before the reply starts:
 * a reply that breaks off midway is reported, never silently mixed with another model's text.
 */
export const withFallback = (
  main: ChatModel,
  fallback: ChatModel,
  waitMilliseconds = firstAnswerMilliseconds,
) =>
  wrapLanguageModel({
    model: main,
    middleware: {
      specificationVersion: "v4",
      wrapStream: async ({ params }) => {
        const silence = new AbortController();
        const timer = setTimeout(() => silence.abort(), waitMilliseconds);
        const abortSignal = AbortSignal.any([
          silence.signal,
          ...(params.abortSignal ? [params.abortSignal] : []),
        ]);
        try {
          return await main.doStream({ ...params, abortSignal });
        } catch (error) {
          // The person pressed stop: nothing should answer any more.
          if (params.abortSignal?.aborted) throw error;
          log.warn("The main AI failed, so the fallback answers", {
            errorName: error instanceof Error ? error.name : "NonErrorFailure",
          });
          return await fallback.doStream(params);
        } finally {
          clearTimeout(timer);
        }
      },
    },
  });
