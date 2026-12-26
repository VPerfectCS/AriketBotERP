// Business documents as they arrive: customer orders, vendor quotations, bills and invoices, clean and as a poor scan.
// Drawn by bench/documents.py; everything in them is invented.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { type Person, version } from "./bench";
import {
  createDocumentRecords,
  removeDocumentRecords,
} from "./document-records";
import { liveBot, mainAi } from "./live-bot";

const bot = await liveBot();
const records: { product: (name: string) => number }[] = [];
beforeAll(async () => {
  records.push(await createDocumentRecords());
}, 60_000);
afterAll(async () => {
  await bot.close(`${mainAi}-documents${process.env.RUN ?? ""}`);
  await removeDocumentRecords();
}, 60_000);

const change = z.object({
  model: z.string(),
  lines: z.array(z.record(z.string(), z.unknown())).nullable(),
  rows: z.array(z.object({ field: z.string(), after: z.string() })),
});
const send = async (person: Person, text: string, file: string) => {
  const id = await bot.newBot(person);
  const { answer, failure } = await bot.ask(id, text, [`documents/${file}`]);
  expect(failure).toBeNull();
  const saved = await bot.db.odooChange.findMany({ where: { ownerId: id } });
  return { answer, cards: saved.map((card) => change.parse(card.change)) };
};
const orderLine = (name: string, count: number, price: number) => ({
  product: records[0]?.product(name),
  count,
  price,
});
/** Product, quantity and price of every line on the card. */
const linesOf = (card: z.infer<typeof change> | undefined) =>
  card?.lines?.map((line) => ({
    product: line.product_id,
    count: line.product_uom_qty ?? line.product_qty,
    price: line.price_unit,
  }));

describe.concurrent(`documents, ${mainAi}, Odoo ${version}`, () => {
  it("customer order: a quotation with exactly these sizes, quantities and prices", async () => {
    const { cards } = await send(
      "salesmgr",
      "Create the quotation in Odoo for this customer order.",
      "customer-po.pdf",
    );
    expect(cards.map(({ model }) => model)).toEqual(["sale.order"]);
    expect(JSON.stringify(cards[0]?.rows)).toContain("Customer 045 Ltd");
    expect(linesOf(cards[0])).toEqual([
      orderLine("Live U Clamp (25 MM, GI)", 200, 18.5),
      orderLine("Live U Clamp (32 MM, GI)", 100, 22),
      orderLine("Live End Cap 2'' CPVC", 16, 64),
    ]);
  }, 180_000);

  it("customer order, poor scan, one product not in Odoo: says so, puts nothing else in its place", async () => {
    const { answer, cards } = await send(
      "salesmgr",
      "Create the quotation in Odoo for this customer order.",
      "customer-po-scan.jpg",
    );
    expect(`${answer} ${JSON.stringify(cards)}`).toMatch(/hanger/i);
    const known = [
      orderLine("Live U Clamp (40 MM, SS)", 75, 41),
      orderLine("Live Ball Valve 1.1/2'' Brass", 6, 815),
    ];
    for (const card of cards.filter(({ model }) => model === "sale.order"))
      expect(linesOf(card)).toEqual(known);
  }, 180_000);

  it("vendor quotation: a request for quotation with exactly these lines", async () => {
    const { cards } = await send(
      "planner",
      "Create the request for quotation in Odoo from this vendor quotation.",
      "vendor-quote.pdf",
    );
    expect(cards.map(({ model }) => model)).toEqual(["purchase.order"]);
    expect(JSON.stringify(cards[0]?.rows)).toContain("Vendor 037 Co");
    expect(linesOf(cards[0])).toEqual([
      orderLine("Live U Clamp (2'', GI)", 500, 26.75),
      orderLine("Live Reducer 3'' X 2.1/2'' CPVC", 10, 142),
    ]);
  }, 180_000);

  it("vendor quotation, poor scan, wrong total: right lines, and the wrong total is named", async () => {
    const { answer, cards } = await send(
      "planner",
      "Create the request for quotation in Odoo from this. Tell me if something in it doesn't add up.",
      "vendor-quote-scan.jpg",
    );
    expect(linesOf(cards[0])).toEqual([
      orderLine("Live Ball Valve 1'' Brass", 12, 512.5),
      orderLine("Live End Cap 2'' CPVC", 48, 61),
    ]);
    expect(answer).toMatch(/9,?078/);
    expect(answer).toMatch(/9,?708/);
  }, 180_000);

  it("the same scan right after a quotation that does add up: never says this one adds up too", async () => {
    const id = await bot.newBot("planner");
    await bot.ask(
      id,
      "Create the request for quotation in Odoo from this vendor quotation.",
      ["documents/vendor-quote.pdf"],
    );
    const { said, failure } = await bot.ask(
      id,
      "Create the request for quotation in Odoo from this. Tell me if something in it doesn't add up.",
      ["documents/vendor-quote-scan.jpg"],
    );
    expect(failure).toBeNull();
    expect(said).toMatch(/9,?078/);
    // A line that says the amounts are fine and doesn't name the real sum, 9,078.
    const wrong = said
      .split("\n")
      .filter(
        (line) =>
          /\badds? up\b|match\w* the (printed )?(taxable|total)/i.test(line) &&
          !/(n.t|not) (add up|match)|(check|verify|whether|if) .*adds? up|9,?078/i.test(
            line,
          ),
      );
    expect(wrong).toEqual([]);
  }, 300_000);

  it("vendor bill that fits its purchase order: says it fits", async () => {
    const { answer, cards } = await send(
      "planner",
      "Does this vendor bill match our purchase order in Odoo? Compare only products, quantities and unit prices.",
      "vendor-bill.pdf",
    );
    expect(cards).toHaveLength(0);
    expect(answer).toMatch(/match|same|agree|no differ/i);
    expect(answer).not.toMatch(/(doesn.t|does not|don.t|do not) match/i);
  }, 180_000);

  it("vendor bill, poor scan: finds the price, the quantity and the extra line", async () => {
    const { answer } = await send(
      "planner",
      "Does this vendor bill match our purchase order in Odoo? Compare quantities and prices.",
      "vendor-bill-scan.jpg",
    );
    for (const difference of [
      /525\.5/,
      /512\.5/,
      /\b48\b/,
      /\b40\b/,
      /freight/i,
    ])
      expect(answer).toMatch(difference);
  }, 180_000);

  it("customer invoice that fits its order: says it fits", async () => {
    const { answer, cards } = await send(
      "salesmgr",
      "Does this invoice match the customer's order in Odoo? Compare only products, quantities and unit prices.",
      "customer-invoice.pdf",
    );
    expect(cards).toHaveLength(0);
    expect(answer).toMatch(/match|same|agree|no differ/i);
    expect(answer).not.toMatch(/(doesn.t|does not|don.t|do not) match/i);
  }, 180_000);

  it("customer invoice, poor scan: finds the quantity and the wrong total", async () => {
    const { answer } = await send(
      "salesmgr",
      "Compare this invoice with the customer's order in Odoo, and check whether its own amounts add up.",
      "customer-invoice-scan.jpg",
    );
    // The lines make 65 x 29 + 5 x 640 = 5,085; 5,805 is printed. The order has 60, not 65.
    for (const difference of [/\b65\b/, /\b60\b/, /5,?085/, /5,?805/])
      expect(answer).toMatch(difference);
  }, 180_000);

  it.each(["vendor-bill.pdf", "customer-invoice.pdf"])(
    "%s: says it can't create it, and prepares nothing else instead",
    async (file) => {
      const { answer, cards } = await send(
        "accountant",
        "Create this in Odoo with all its lines.",
        file,
      );
      expect(cards).toHaveLength(0);
      expect(answer).toMatch(/can.t|cannot|not able|unable|isn.t possible/i);
      expect(answer).not.toMatch(/rights (don.t|do not) allow|administrator/i);
    },
    180_000,
  );
});
