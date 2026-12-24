import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tool } from "ai";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { runBotTurn } from "~/server/agent/run-bot-turn";
import { saveTracing } from "~/server/settings/tracing-settings";
import { createAgentTest } from "~/server/testing/agent-test";
import { testTracing } from "~/server/tracing/test-tracing";
import { currentTracing, flushTraces } from "~/server/tracing/turn-tracing";

const agentTest = await createAgentTest();
const { db, botId, chat, setup, userMessage, runs } = agentTest;

const received: { url?: string; authorization?: string; body: string }[] = [];
const answer = { status: 200 };
const collector = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    received.push({
      url: request.url,
      authorization: request.headers.authorization,
      body: Buffer.concat(chunks).toString("latin1"),
    });
    response.writeHead(answer.status).end();
  });
});
const addressOf = (address: AddressInfo | string | null) =>
  typeof address === "object" && address !== null
    ? `http://127.0.0.1:${address.port}`
    : "";
const connection = (includeContent: boolean) => ({
  service: "langfuse" as const,
  address: addressOf(collector.address()),
  account: "pk-1",
  includeContent,
  key: "sk-1",
});

beforeAll(
  () =>
    new Promise<void>((resolve) => collector.listen(0, "127.0.0.1", resolve)),
);
beforeEach(async () => {
  await agentTest.seed();
  received.length = 0;
  answer.status = 200;
});
afterAll(async () => {
  await flushTraces();
  collector.close();
  await agentTest.close();
});

const askAboutDebts = async () => {
  const { deps } = setup(
    [
      { toolCall: { toolName: "look", input: '{"q":"zebra-input"}' } },
      { text: "zebra-answer" },
    ],
    {
      composioTools: async () => ({
        look: tool({
          inputSchema: z.object({ q: z.string() }),
          execute: async () => "zebra-output",
        }),
      }),
      tracing: await currentTracing(db),
    },
  );
  const turn = await runBotTurn(
    { botId, messages: [userMessage("u1", "zebra-question")], source: chat },
    deps,
  );
  await turn.finished;
  await flushTraces();
  return received.map(({ body }) => body).join("");
};

describe("tracing", () => {
  it("sends nothing while it is off", async () => {
    expect(await askAboutDebts()).toBe("");
  });

  it("sends steps and times but no question, answer, tool data or instructions", async () => {
    await saveTracing(db, connection(false));
    const sent = await askAboutDebts();
    expect(received[0]).toMatchObject({
      url: "/api/public/otel/v1/traces",
      authorization: `Basic ${Buffer.from("pk-1:sk-1").toString("base64")}`,
    });
    expect(sent).toContain("look");
    expect(sent).toContain((await runs())[0]?.id);
    expect(sent).not.toMatch(/zebra|Riley|Nova/);
  });

  it("sends the content once the administrator switches it on", async () => {
    await saveTracing(db, connection(true));
    const sent = await askAboutDebts();
    for (const part of ["question", "input", "output", "answer"])
      expect(sent).toContain(`zebra-${part}`);
  });

  it("lets a turn finish when the tracing service is down", async () => {
    await saveTracing(db, {
      ...connection(false),
      address: "http://127.0.0.1:9",
    });
    await askAboutDebts().catch(() => undefined);
    expect((await runs())[0]).toMatchObject({ status: "succeeded" });
  });

  it("tells wrong keys from a wrong address", async () => {
    expect(await testTracing(connection(false))).toEqual({ ok: true });
    answer.status = 401;
    expect(await testTracing(connection(false))).toMatchObject({
      message: "The service refused these keys.",
    });
    answer.status = 404;
    expect(await testTracing(connection(false))).toMatchObject({
      message: expect.stringContaining("no tracing service"),
    });
  });
});
