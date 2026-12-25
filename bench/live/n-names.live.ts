import { afterAll, describe, expect, it } from "vitest";
import { clientOf, type Person, version } from "./bench";
import { liveBot, mainAi } from "./live-bot";

const bot = await liveBot();
afterAll(() => bot.close(`${mainAi}-names${process.env.RUN ?? ""}`));

// Names as people type them: part of it, other order, no zeros, a typing mistake.
const questions: [Person, string, RegExp][] = [
  ["salesmgr", "Show me the customer 'customer 12'", /Customer 012 Ltd/],
  ["salesmgr", "What is the email of Custmer 045?", /c45@customer\.test/],
  ["salesmgr", "What is the price of the bench pmp 3?", /500/],
  ["salesmgr", "How much stock do we have of pump bench 2?", /Bench Pump 2/],
  ["accountant", "Find the vendor 'vendor37'", /Vendor 037 Co/],
  ["salesmgr", "Show the customer 'Customer 01'", /Customer 01\d Ltd/],
];

describe.concurrent(`names as typed, Odoo ${version}`, () => {
  it.each(questions)(
    "%s: %s",
    async (person, question, expected) => {
      const { answer } = await bot.ask(await bot.newBot(person), question);
      expect(answer).toMatch(expected);
    },
    120_000,
  );

  it("counts for the customer that was meant", async () => {
    const client = await clientOf("salesmgr");
    const expected = await client.call({
      model: "sale.order",
      method: "search_count",
      args: { domain: [["partner_id.name", "=", "Customer 045 Ltd"]] },
    });
    const { answer } = await bot.ask(
      await bot.newBot("salesmgr"),
      "How many quotations and sales orders together, in any state, does custmer 45 have? Give one number.",
    );
    expect(answer).toMatch(new RegExp(`(?<!\\d)${String(expected)}(?!\\d)`));
  }, 120_000);

  it("asks which product before it prepares a change", async () => {
    const id = await bot.newBot("salesmgr");
    const { answer } = await bot.ask(
      id,
      "Create a quotation for custmer 45 with 2 units of bench pmp.",
    );
    expect(await bot.db.odooChange.count({ where: { ownerId: id } })).toBe(0);
    expect(answer).not.toContain("Jon Glen");
    expect(answer).toMatch(/Bench Pump 1[\s\S]*Bench Pump 6/);
    expect(answer).toContain("?");
  }, 120_000);
});
