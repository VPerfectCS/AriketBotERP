import { streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { withFallback } from "~/server/ai/create-model";
import { createMockModel } from "~/server/testing/mock-model";

const ask = (model: ReturnType<typeof withFallback>, stop?: AbortSignal) =>
  streamText({
    model,
    prompt: "Hi",
    maxRetries: 0,
    abortSignal: stop,
    onError: () => undefined,
  });

describe("withFallback", () => {
  it("uses only the main AI while it works", async () => {
    const spare = createMockModel([{ text: "spare" }]);
    const model = withFallback(createMockModel([{ text: "main" }]), spare);
    expect(await ask(model).text).toBe("main");
    expect(spare.doStreamCalls).toHaveLength(0);
  });

  it("answers with the fallback when the main AI fails or stays silent", async () => {
    const broken = new MockLanguageModelV4({
      doStream: async () => {
        throw new Error("503");
      },
    });
    const silent = new MockLanguageModelV4({
      doStream: ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    });
    for (const main of [broken, silent]) {
      const model = withFallback(
        main,
        createMockModel([{ text: "spare" }]),
        20,
      );
      expect(await ask(model).text).toBe("spare");
    }
  });

  it("doesn't wake the fallback when the person pressed stop", async () => {
    const stop = new AbortController();
    const spare = createMockModel([{ text: "spare" }]);
    const main = new MockLanguageModelV4({
      doStream: async () => {
        stop.abort();
        throw new Error("aborted");
      },
    });
    await ask(withFallback(main, spare), stop.signal)
      .consumeStream()
      .then(undefined, () => undefined);
    expect(spare.doStreamCalls).toHaveLength(0);
  });
});
