import { setTimeout as wait } from "node:timers/promises";
import { expect, it } from "vitest";
import { z } from "zod";
import { runBotTurn } from "~/server/agent/run-bot-turn";
import { currentTracing, flushTraces } from "~/server/tracing/turn-tracing";
import { saveTracing } from "~/server/settings/tracing-settings";
import { liveBot } from "./live-bot";

const project = `ariketboterp-test-${Date.now()}`;
const address = "https://api.smith.langchain.com";
const key = process.env.LANGSMITH_API_KEY ?? "";
const ask = async (path: string, body?: object) => {
  const response = await fetch(`${address}/api/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "x-api-key": key, "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return z.json().parse(await response.json());
};

it("a real turn arrives in LangSmith without the question or Odoo data", async () => {
  const bot = await liveBot();
  await saveTracing(bot.db, {
    service: "langsmith",
    address,
    account: project,
    includeContent: false,
    key,
  });
  const id = await bot.newBot("accountant");
  bot.deps.tracing = await currentTracing(bot.db);
  const turn = await runBotTurn(
    {
      botId: id,
      source: { kind: "chat", threadId: id, channel: "web" },
      messages: [
        {
          id: "m1",
          role: "user",
          parts: [{ type: "text", text: "How many zebra-overdue invoices?" }],
        },
      ],
    },
    bot.deps,
  );
  await turn.finished;
  await flushTraces();
  const found = async (tries = 12): Promise<string> => {
    const [session] = z
      .array(z.object({ id: z.string() }))
      .catch([])
      .parse(await ask(`sessions?name=${project}`));
    const runs =
      session === undefined
        ? null
        : JSON.stringify(
            await ask("runs/query", { session: [session.id], limit: 50 }),
          );
    if (runs !== null && runs.includes("odoo_total")) return runs;
    if (tries === 0) return runs ?? "nothing arrived";
    await wait(4_000);
    return found(tries - 1);
  };
  const runs = await found();
  const names = [...runs.matchAll(/"name":"([^"]+)"/g)].map(([, name]) => name);
  console.warn(project, names.join(", "));
  expect(runs).toContain("odoo_total");
  expect(runs).not.toContain("zebra");
  expect(runs).not.toContain("invoice_date_due");
  await bot.close("langsmith");
}, 120_000);
