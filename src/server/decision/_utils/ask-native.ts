import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createTypeSafeAi } from "@ai-sdk/typesafe-ai";
import { experimental_decide, type Experimental_DecisionModel } from "ai";
import type { decisionQuestions } from "~/server/decision/decision-questions";
import type { DecisionConnection } from "~/server/settings/decision-providers.schema";

export type Picks = Record<string, { choice: string; sure: number }>;

/** The service's own decision model; null when it has none and a chat model must stand in. */
export const nativeModel = (
  connection: DecisionConnection,
): Experimental_DecisionModel | null => {
  const apiKey = connection.apiKey ?? "";
  if (connection.provider === "typesafe")
    return createTypeSafeAi({ apiKey }).decisionModel(connection.model);
  if (connection.provider === "openai")
    return createOpenAI({ apiKey }).decisionModel(connection.model);
  if (connection.provider === "anthropic")
    return createAnthropic({ apiKey }).decisionModel(connection.model);
  return null;
};

/** Asks a real decision model, which answers every question at once with probabilities. */
export const askNative = async (
  model: Experimental_DecisionModel,
  state: Record<string, string>,
  questions: ReturnType<typeof decisionQuestions>,
  abortSignal: AbortSignal,
): Promise<Picks> => {
  const { answers } = await experimental_decide({
    model,
    state,
    questions,
    abortSignal,
    maxRetries: 0,
  });
  return Object.fromEntries(
    Object.entries(answers).map(([name, answer]) => [
      name,
      {
        choice: answer.choice,
        // A model that gives no probabilities has only its choice.
        sure: answer.probabilities?.[answer.choice] ?? 1,
      },
    ]),
  );
};
