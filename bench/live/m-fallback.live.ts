// The main AI fails for real and OpenAI has to take over, with real Odoo data.
import { describe, expect, it } from "vitest";
import { aiProviders } from "~/server/settings/ai-providers.schema";
import { seed, version } from "./bench";
import { createLiveBot } from "./bot";
import { failingAi } from "./failing-ai";

const metaKey = process.env.META_API_KEY ?? "";
const openai = (apiKey = process.env.OPENAI_API_KEY ?? "") => ({
  choice: {
    provider: "openai" as const,
    model: aiProviders.openai.defaultModel,
    baseUrl: null,
  },
  apiKey,
});
const meta = (apiKey: string) => ({
  choice: {
    provider: "meta" as const,
    model: aiProviders.meta.defaultModel,
    baseUrl: null,
  },
  apiKey,
});
const through = (baseUrl: string) => ({
  choice: {
    provider: "custom" as const,
    model: aiProviders.meta.defaultModel,
    baseUrl,
  },
  apiKey: metaKey,
});
type Bot = Awaited<ReturnType<typeof createLiveBot>>;

const orders = seed.truth.salesmgr.orders;
const total =
  orders === undefined || orders === "denied"
    ? "none"
    : String(Math.floor(orders.sum ?? 0));
const askTotal = async (bot: Bot) =>
  bot.ask(
    await bot.newBot("salesmgr"),
    "Total value of all confirmed sales orders?",
  );
const askLead = async (bot: Bot, name: string) => {
  const id = await bot.newBot("sales");
  const turn = await bot.ask(
    id,
    `Create an opportunity called "${name}" with expected revenue 4500.`,
  );
  const cards = await bot.db.odooChange.findMany({ where: { ownerId: id } });
  return { turn, cards, id };
};

describe.concurrent(`the main AI fails on Odoo ${version}`, () => {
  it("wrong key: the fallback answers right and proposes a change once", async () => {
    const bot = await createLiveBot({
      main: meta("wrong-key-for-this-test"),
      fallback: openai(),
    });
    const [read, lead] = await Promise.all([
      askTotal(bot),
      askLead(bot, "Fallback lead"),
    ]);
    expect(read.failure).toBeNull();
    expect(read.answer.replaceAll(/[,\s]/g, "")).toContain(total);
    expect(lead.turn.failure).toBeNull();
    await bot.close("fallback-key");
    expect(
      lead.cards.map(({ status }) => status),
      lead.turn.answer,
    ).toEqual(["proposed"]);
  }, 120_000);

  it("key withdrawn after the card was made: still one card, and an answer", async () => {
    const ai = await failingAi(1, "refuse");
    const bot = await createLiveBot({
      main: through(ai.baseUrl),
      fallback: openai(),
    });
    const { turn, cards, id } = await askLead(bot, "Half way lead");
    expect(ai.seen.passed).toBe(1);
    expect(ai.seen.failed).toBeGreaterThan(0);
    expect(turn.failure).toBeNull();
    expect(turn.answer).toMatch(/confirm|card|button|waiting/i);
    expect(cards.map(({ status }) => status)).toEqual(["proposed"]);
    // One reply in the chat, not one per AI.
    const replies = await bot.db.message.findMany({
      where: { threadId: id, role: "assistant" },
    });
    expect(replies).toHaveLength(1);
    await bot.close("fallback-half-way");
    ai.close();
  }, 120_000);

  it("main AI stays silent: the fallback answers after the wait", async () => {
    const ai = await failingAi(0, "silent");
    const bot = await createLiveBot({
      main: through(ai.baseUrl),
      fallback: openai(),
    });
    const id = await bot.newBot("salesmgr");
    const turn = await bot.ask(id, "Hi, what can you do for me?");
    expect(turn.failure).toBeNull();
    expect(turn.answer).toMatch(/odoo/i);
    expect(turn.seconds).toBeGreaterThan(40);
    await bot.close("fallback-silent");
    ai.close();
  }, 120_000);

  it("both fail: a plain message, no answer and no card", async () => {
    const bot = await createLiveBot({
      main: meta("wrong-key-for-this-test"),
      fallback: openai("wrong-key-for-this-test"),
    });
    const { turn, cards } = await askLead(bot, "Nobody there");
    expect(turn.failure).toMatch(/\w+ \w+/);
    expect(turn.failure).not.toMatch(/wrong-key|stack|undefined/i);
    expect(turn.answer).toBe("");
    expect(cards).toEqual([]);
    await bot.close("fallback-none");
  }, 120_000);
});
