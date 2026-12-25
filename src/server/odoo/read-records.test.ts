import { describe, expect, it } from "vitest";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { totalRecords } from "~/server/odoo/read-records";

/** An Odoo that answers a grouped total with these rows, in this order. */
const clientWith = (groupRows: Json[], version = 20): OdooClient => ({
  version,
  uid: 5,
  call: async ({ method }) =>
    method === "fields_get"
      ? {
          partner_id: { type: "many2one", string: "Customer" },
          date_order: { type: "datetime", string: "Order Date" },
        }
      : groupRows,
});
// Odoo gives customers by name, so the biggest one is often far down.
const customers = Array.from({ length: 163 }, (_, index) => ({
  partner_id: [index, `Customer ${index}`],
  __count: 1,
  "amount_total:sum": (index * 37) % 163,
}));
const byCustomer = {
  model: "sale.order",
  domain: [],
  sumField: "amount_total",
  groupBy: "partner_id",
};

describe("totals per group", () => {
  it("ranks all groups before it cuts the list, and says that it did", async () => {
    const total = await totalRecords(clientWith(customers), byCustomer);
    const sums = total.groups?.map(({ sum }) => sum) ?? [];
    expect(sums.slice(0, 5)).toEqual([162, 161, 160, 159, 158]);
    expect(sums.slice(-2)).toEqual([1, 0]);
    expect(sums).toHaveLength(80);
    expect(total.groupCount).toBe(163);
    expect(total.count).toBe(163);
    expect(total.groupsNote).toMatch(/83 groups in between/);
  });

  it("ranks by count when nothing is added up", async () => {
    const rows = [1, 9, 4].map((count) => ({
      partner_id: [count, `C${count}`],
      __count: count,
    }));
    const total = await totalRecords(clientWith(rows), {
      model: "sale.order",
      domain: [],
      groupBy: "partner_id",
    });
    expect(total.groups?.map(({ count }) => count)).toEqual([9, 4, 1]);
    expect(total).not.toHaveProperty("groupsNote");
  });

  it("keeps periods in order of time, the latest ones when there are too many", async () => {
    const days = Array.from({ length: 100 }, (_, index) => ({
      "date_order:day": `day ${index}`,
      __count: (index * 7) % 10,
    }));
    const total = await totalRecords(clientWith(days), {
      model: "sale.order",
      domain: [],
      groupBy: "date_order:day",
    });
    expect(total.groups?.[0]?.group).toBe("day 20");
    expect(total.groups?.at(-1)?.group).toBe("day 99");
    expect(total.groupsNote).toMatch(/20 earlier/);
  });
});
