// From the team test: "Which 5 customers have the highest total of confirmed sales orders?" was answered from the first 80 names.
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { clientOf, version } from "./bench";
import { liveBot, mainAi } from "./live-bot";

const bot = await liveBot();
afterAll(() => bot.close(`${mainAi}-top${process.env.RUN ?? ""}`));

/** Every customer's total, added up here from the orders themselves, largest first. */
const customerTotals = async () => {
  const orders = z
    .array(
      z.object({
        partner_id: z.tuple([z.number(), z.string()]),
        amount_total: z.number(),
      }),
    )
    .parse(
      await (
        await clientOf("salesmgr")
      ).call({
        model: "sale.order",
        method: "search_read",
        args: {
          domain: [["state", "=", "sale"]],
          fields: ["partner_id", "amount_total"],
        },
      }),
    );
  const sums = new Map<string, number>();
  for (const { partner_id, amount_total } of orders)
    sums.set(partner_id[1], (sums.get(partner_id[1]) ?? 0) + amount_total);
  return [...sums.entries()].sort(([, a], [, b]) => b - a);
};
const digits = (text: string) => text.replaceAll(/(?<=\d)[,\s](?=\d)/g, "");

describe.concurrent(`top and bottom, ${mainAi}, Odoo ${version}`, () => {
  it.each([
    "Which 5 customers have the highest total of confirmed sales orders?",
    "Top 5 customers by confirmed sales?",
    "कन्फर्म हुए सेल्स ऑर्डर के कुल मूल्य के हिसाब से सबसे बड़े 5 ग्राहक कौन से हैं?",
  ])(
    "%s",
    async (question) => {
      const top = (await customerTotals()).slice(0, 5);
      const { answer } = await bot.ask(await bot.newBot("salesmgr"), question);
      for (const [name, sum] of top) {
        expect(answer).toContain(name.replace(" Ltd", ""));
        expect(digits(answer)).toContain(String(Math.floor(sum)));
      }
    },
    120_000,
  );

  it("the customer with the lowest total", async () => {
    const totals = await customerTotals();
    const [, lowest = 0] = totals.at(-1) ?? [];
    const { answer } = await bot.ask(
      await bot.newBot("salesmgr"),
      "Which customer with confirmed sales orders has the lowest total?",
    );
    expect(digits(answer)).toContain(String(Math.floor(lowest)));
  }, 120_000);
});
