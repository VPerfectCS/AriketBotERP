import { writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { askDecision } from "~/server/decision/decide";
import {
  type DecisionProviderId,
  decisionProviders,
} from "~/server/settings/decision-providers.schema";
import { labelled } from "./decision-questions";

const keys: Partial<Record<DecisionProviderId, string | undefined>> = {
  typesafe: process.env.TYPESAFE_API_KEY,
  meta: process.env.META_API_KEY,
  openai: process.env.OPENAI_API_KEY,
  sarvam: process.env.SARVAM_API_KEY,
  deepseek: process.env.DEEPSEEK_API_KEY,
};
const only = process.env.DECIDER;
const tokens = { count: 0 };
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", async (...input: Parameters<typeof fetch>) => {
  const response = await realFetch(...input);
  const usage = /"usage"\s*:\s*(\{[^}]*\})/.exec(await response.clone().text());
  for (const part of usage?.[1]?.matchAll(
    /"(?:prompt|completion|input|output)_tokens"\s*:\s*(\d+)/g,
  ) ?? [])
    tokens.count += Number(part[1]);
  return response;
});

// One service after another, two questions at a time, so times are not our own queueing.
it.each(
  Object.entries(keys).filter(([id]) => only === undefined || id === only),
)(
  "%s",
  async (id, key) => {
    const provider = id as DecisionProviderId;
    tokens.count = 0;
    const rows: object[] = [];
    const queue = [...labelled];
    const work = async () => {
      for (;;) {
        const next = queue.shift();
        if (next === undefined) return;
        const [message, expected] = next;
        const startedAt = performance.now();
        const got = await askDecision(
          {
            provider,
            model: decisionProviders[provider].defaultModel,
            baseUrl: null,
            apiKey: key ?? null,
          },
          { message, previous: undefined, databases: ["Bench"] },
          AbortSignal.timeout(20_000),
        ).catch((error: Error) => ({
          error: `${error.name}: ${error.message}`,
        }));
        const milliseconds = Math.round(performance.now() - startedAt);
        if ("error" in got) {
          rows.push({ message, milliseconds, error: got.error.slice(0, 200) });
          continue;
        }
        rows.push({
          message,
          milliseconds,
          got: { area: got.area, action: got.action, ready: got.ready },
          expected,
          // The harmful mistakes: details of the wrong area, or a lookup that answers another question.
          wrongArea: got.area !== null && got.area !== expected.area,
          wrongReady: got.ready !== null && got.ready !== expected.ready,
          rightArea: got.area === expected.area,
          rightAction: got.action === expected.action,
          rightReady: got.ready === expected.ready,
        });
      }
    };
    await Promise.all([work(), work()]);
    writeFileSync(
      new URL(`../run/decide-${provider}.json`, import.meta.url),
      JSON.stringify({ tokens: tokens.count, rows }, null, 1),
    );
    expect(rows).toHaveLength(labelled.length);
  },
  300_000,
);
