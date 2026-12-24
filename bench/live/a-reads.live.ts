import { describe, expect, it } from "vitest";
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
});
