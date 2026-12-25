import { describe, expect, it } from "vitest";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { searchRecords } from "~/server/odoo/read-records";

const text = { type: "char", string: "Text" };
/** An Odoo with `count` orders of two lines each. */
const odooWith = (count: number, refuse?: string) => {
  const calls: { model: string; args: Record<string, Json> | undefined }[] = [];
  const client: OdooClient = {
    version: 20,
    uid: 5,
    call: async ({ model, method, args }): Promise<Json> => {
      if (method === "search_read") calls.push({ model, args });
      if (method === "search_count") return count;
      if (model === refuse) throw new Error("no rights");
      const isLine = model.endsWith(".line");
      if (method === "fields_get")
        return isLine
          ? { order_id: text, product_id: text, price_unit: text }
          : { name: text, amount_total: text, order_line: text };
      return Array.from(
        { length: isLine ? count * 2 : count },
        (_, index): Json =>
          isLine
            ? {
                id: 100 + index,
                order_id: [1 + (index % count), "S"],
                product_id: [index, `Clamp ${index}`],
              }
            : { id: 1 + index, name: `S${1 + index}`, order_line: [100] },
      );
    },
  };
  return { client, calls };
};
const search = (client: OdooClient, model: string, fields?: string[]) =>
  searchRecords(client, { model, domain: [], fields });

describe("lines of orders and invoices", () => {
  it("come along with a few orders, each with its own", async () => {
    const { client } = odooWith(2);
    const { records } = await search(client, "sale.order");
    expect(records).toEqual([
      {
        id: 1,
        name: "S1",
        lines: [{ product_id: [0, "Clamp 0"] }, { product_id: [2, "Clamp 2"] }],
      },
      {
        id: 2,
        name: "S2",
        lines: [{ product_id: [1, "Clamp 1"] }, { product_id: [3, "Clamp 3"] }],
      },
    ]);
  });

  it("stay away from a longer list, unless they are asked for", async () => {
    const { client, calls } = odooWith(5);
    await search(client, "purchase.order");
    expect(calls).toHaveLength(1);
    const { records } = await search(client, "purchase.order", ["order_line"]);
    expect(records[0]?.lines).toHaveLength(2);
    const long = await search(odooWith(11).client, "sale.order", [
      "order_line",
    ]);
    expect(long.linesNote).toMatch(/at most 10/);
  });

  it("of plain journal entries, which can hold wages, are never read", async () => {
    const { client, calls } = odooWith(1);
    await search(client, "account.move");
    expect(calls.at(-1)?.args?.domain).toContainEqual([
      "move_id.move_type",
      "!=",
      "entry",
    ]);
  });

  it("without rights to them, the orders still come", async () => {
    const { client } = odooWith(1, "sale.order.line");
    const found = await search(client, "sale.order");
    expect(found.records).toHaveLength(1);
    expect(found.linesNote).toMatch(/could not be read/);
  });
});
