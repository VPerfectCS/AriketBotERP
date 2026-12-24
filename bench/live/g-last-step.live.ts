import { generateText, isStepCount, tool } from "ai";
import { expect, it } from "vitest";
import { z } from "zod";
import { createModel } from "~/server/ai/create-model";

// The bot's last allowed step may only answer; Meta refuses that wish in its usual form.
it("Muse still answers in words on the last step", async () => {
  const { text, steps } = await generateText({
    model: createModel({
      provider: "meta",
      model: "muse-ember-1.1",
      baseUrl: null,
      apiKey: process.env.META_API_KEY ?? "",
    }),
    prompt: "How many open orders are there? Use the tool, then answer.",
    tools: {
      count_orders: tool({
        description: "Counts orders in a state.",
        inputSchema: z.object({ state: z.enum(["open", "closed"]) }),
        execute: async () => ({ count: 41 }),
      }),
    },
    stopWhen: isStepCount(2),
    prepareStep: ({ stepNumber }) =>
      stepNumber === 1 ? { toolChoice: "none" } : {},
  });
  expect(steps).toHaveLength(2);
  expect(text).toContain("41");
}, 60_000);
