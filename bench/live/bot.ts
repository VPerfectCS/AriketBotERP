import { readFileSync, writeFileSync } from "node:fs";
import { vi } from "vitest";
import { z } from "zod";
import type { AgentDeps } from "~/server/agent/agent-deps";
import { runBotTurn } from "~/server/agent/run-bot-turn";
import { currentModel } from "~/server/ai/current-model";
import { loadThreadMessages } from "~/server/channels/_utils/load-thread-messages";
import { createRateLimiter } from "~/server/clients/rate-limit";
import { secretBox } from "~/server/clients/secret-box";
import { saveFile } from "~/server/files/chat-files";
import type { Decide } from "~/server/decision/decide";
import { createMemory } from "~/server/memory/memory";
import { createMemoryFiles } from "~/server/memory/memory-files";
import type { AiChoice } from "~/server/settings/ai-settings.schema";
import { saveAiSettings } from "~/server/settings/ai-settings";
import { createFakeRedis } from "~/server/testing/fake-redis";
import { createTestDb } from "~/server/testing/test-db";
import { database, loginOf, type Person, seed, version } from "./bench";

/** The whole bot against the bench: real AI, real Odoo, its own in-memory app database. */
export const createLiveBot = async (ai: {
  main: { choice: AiChoice; apiKey: string };
  fallback: { choice: AiChoice; apiKey: string } | null;
  decide?: Decide;
}) => {
  const { db, close } = await createTestDb();
  const quiet = vi.spyOn(process.stdout, "write").mockReturnValue(true);
  const memory = await createMemory(db);
  await createMemoryFiles(db);
  quiet.mockRestore();
  await saveAiSettings(db, "main", {
    ...ai.main.choice,
    apiKey: ai.main.apiKey,
  });
  if (ai.fallback !== null)
    await saveAiSettings(db, "fallback", {
      ...ai.fallback.choice,
      apiKey: ai.fallback.apiKey,
    });
  const limiter = createRateLimiter(createFakeRedis().store);
  const deps: AgentDeps = {
    db,
    model: await currentModel(db),
    composioTools: async () => ({}),
    memory,
    decide: ai.decide,
    enforceRateLimit: async () => undefined,
    acquireBotLock: limiter.acquireBotLock,
  };
  const count = { value: 0 };
  const results: object[] = [];

  /** A fresh person with a fresh bot, linked to the bench as `person`. */
  const newBot = async (person: Person) => {
    count.value += 1;
    const id = `${person}-${count.value}`;
    await db.user.create({
      data: { id, name: person, email: `${id}@example.com` },
    });
    await db.bot.create({
      data: {
        id,
        ownerId: id,
        name: "Nova",
        nameKey: "nova",
        palette: "teal",
        shape: "ghost",
      },
    });
    await db.thread.create({ data: { id, botId: id } });
    const login = await loginOf(person);
    await db.odooConnection.create({
      data: {
        ownerId: id,
        name: "Bench",
        origin: login.origin,
        database,
        login: `${person}@bench.test`,
        keyCipher: secretBox().seal(seed.keys[person], `odoo ${id}`),
        version: login.version,
        uid: login.uid,
      },
    });
    return id;
  };

  /** `files`: names in bench/samples, or a name with its content. The bot also gets the chat so far, as on the page. */
  const ask = async (
    botId: string,
    text: string,
    files: (string | { name: string; content: string })[] = [],
  ) => {
    const attached = await Promise.all(
      files.map((file) =>
        saveFile(db, {
          ownerId: botId,
          botId,
          name: typeof file === "string" ? file : file.name,
          bytes: new Uint8Array(
            typeof file === "string"
              ? readFileSync(new URL(`../samples/${file}`, import.meta.url))
              : Buffer.from(file.content),
          ),
        }),
      ),
    );
    const history = await loadThreadMessages(db, botId);
    const startedAt = performance.now();
    const turn = await runBotTurn(
      {
        botId,
        source: { kind: "chat", threadId: botId, channel: "web" },
        messages: [
          ...history,
          {
            id: `${botId}-${startedAt}`,
            role: "user",
            parts: [
              ...attached.map((file) => ({ type: "file" as const, ...file })),
              { type: "text", text },
            ],
          },
        ],
      },
      deps,
    );
    await turn.finished;
    const failure = await turn.failureMessage;
    // Without any answer from an AI these two reject.
    const steps = await Promise.resolve(turn.steps).catch(() => []);
    const usage = await Promise.resolve(turn.totalUsage).catch(() => null);
    const answer = steps.at(-1)?.text ?? "";
    /** Everything the owner sees, also what the bot writes between its lookups. */
    const said = steps.map((step) => step.text).join("\n");
    const result = {
      question: text,
      answer,
      said,
      failure,
      seconds: Math.round((performance.now() - startedAt) / 100) / 10,
      steps: steps.length,
      tools: steps.flatMap((step) =>
        step.toolCalls.map(
          (call) =>
            `${call.toolName} ${JSON.stringify(z.json().parse(call.input))}`,
        ),
      ),
      tokensIn: usage?.inputTokens,
      tokensOut: usage?.outputTokens,
    };
    results.push(result);
    /** Everything the tools gave the AI, for tests that look for things it should never have received. */
    const received = steps.flatMap((step) =>
      step.toolResults.map(({ toolName, input, output }) => ({
        toolName,
        input: z.json().parse(input),
        output: z.json().parse(JSON.parse(JSON.stringify(output))),
      })),
    );
    return { ...result, received };
  };

  return {
    db,
    deps,
    newBot,
    ask,
    close: async (name: string) => {
      writeFileSync(
        new URL(`../run/bot-${version}-${name}.json`, import.meta.url),
        JSON.stringify(results, null, 1),
      );
      await close();
    },
  };
};
