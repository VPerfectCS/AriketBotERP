import { describe, expect, it } from "vitest";
import { z } from "zod";
import { OdooAccessError } from "~/server/clients/odoo/errors";
import { recordKindOf } from "~/server/odoo/business-areas";
import { searchRecords, totalRecords } from "~/server/odoo/read-records";
import { clientOf, people, seed, version } from "./bench";

describe.each(people)(`reads on Odoo ${version} as %s`, (person) => {
  for (const [area, [model, domain, sumField]] of Object.entries(seed.areas)) {
    if (recordKindOf(model) === undefined) continue;
    it(`${area} match Odoo`, async () => {
      const client = await clientOf(person);
      const expected = seed.truth[person][area];
      const stored = sumField !== null && area !== "projects";
      const ask = () =>
        Promise.all([
          totalRecords(client, {
            model,
            domain,
            ...(stored ? { sumField } : {}),
          }),
          searchRecords(client, { model, domain, limit: 5 }),
        ]);
      if (expected === "denied") {
        await expect(ask()).rejects.toBeInstanceOf(OdooAccessError);
        return;
      }
      const [total, list] = await ask();
      expect(total.count).toBe(expected?.count);
      expect(list.total).toBe(expected?.count);
      if (stored) expect(total.sum).toBeCloseTo(expected?.sum ?? 0, 0);
      if (total.count === 0) expect(total.note).toMatch(/that you can access/);
    });
  }
});

describe(`groups on Odoo ${version}`, () => {
  it("adds up to the whole", async () => {
    const client = await clientOf("salesmgr");
    const input = {
      model: "crm.lead",
      domain: [],
      sumField: "expected_revenue",
    };
    const whole = await totalRecords(client, input);
    const grouped = await totalRecords(client, {
      ...input,
      groupBy: "user_id",
    });
    expect(grouped.groups?.length).toBeGreaterThan(1);
    expect(grouped.count).toBe(whole.count);
    expect(grouped.sum).toBeCloseTo(whole.sum ?? 0, 0);
  });

  // From the team test: with more than 80 customers the biggest ones were cut off.
  it("puts the customers with the highest total first", async () => {
    const client = await clientOf("salesmgr");
    const domain = [["state", "=", "sale"]];
    const orders = z
      .array(
        z.object({
          partner_id: z.tuple([z.number(), z.string()]),
          amount_total: z.number(),
        }),
      )
      .parse(
        await client.call({
          model: "sale.order",
          method: "search_read",
          args: { domain, fields: ["partner_id", "amount_total"] },
        }),
      );
    const sums = new Map<string, number>();
    for (const { partner_id, amount_total } of orders)
      sums.set(partner_id[1], (sums.get(partner_id[1]) ?? 0) + amount_total);
    const top = [...sums.values()].sort((a, b) => b - a).slice(0, 5);
    const { groups, groupCount } = await totalRecords(client, {
      model: "sale.order",
      domain,
      sumField: "amount_total",
      groupBy: "partner_id",
    });
    expect(groupCount).toBe(sums.size);
    expect(sums.size).toBeGreaterThan(80);
    top.forEach((sum, index) =>
      expect(groups?.[index]?.sum).toBeCloseTo(sum, 1),
    );
  });
});
