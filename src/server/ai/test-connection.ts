import "server-only";
import { APICallError, generateText, tool } from "ai";
import { z } from "zod";
import { createModel } from "~/server/ai/create-model";
import type { AiConnection } from "~/server/settings/ai-settings.schema";

const waitMilliseconds = 30_000;

const reasonOf = (error: unknown) => {
  if (!APICallError.isInstance(error))
    return "The service didn't answer. Check the address and try again.";
  if (error.statusCode === 401 || error.statusCode === 403)
    return "The service didn't accept this API key.";
  if (error.statusCode === 404)
    return "The service doesn't know this model. Check its name.";
  if (error.statusCode === 429)
    return "The service says the limit or credit of this key is used up.";
  return `The service refused the test (error ${error.statusCode ?? "unknown"}). Check the model's name.`;
};

/** Asks the model one invented question that needs a tool, because a bot is useless on a model without tools. */
export const testConnection = async (connection: AiConnection) => {
  const startedAt = performance.now();
  try {
    const { toolCalls } = await generateText({
      model: createModel(connection),
      prompt: "How many open orders are there? Use the tool.",
      tools: {
        count_orders: tool({
          description: "Counts orders in a state.",
          inputSchema: z.object({ state: z.enum(["open", "closed"]) }),
        }),
      },
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(waitMilliseconds),
    });
    const milliseconds = Math.round(performance.now() - startedAt);
    return toolCalls.length > 0
      ? { ok: true as const, milliseconds }
      : {
          ok: false as const,
          message:
            "The model answered but didn't use the tool it was given, so it can't work with Odoo. Choose another model.",
        };
  } catch (error) {
    return { ok: false as const, message: reasonOf(error) };
  }
};
