import { describe, expect, it } from "vitest";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { closestNames } from "~/server/odoo/closest-names";
import { searchRecords, totalRecords } from "~/server/odoo/read-records";

const pad = (value: number, size: number) => String(value).padStart(size, "0");
const names: Record<string, string[]> = {
  "res.partner": [
    ...Array.from({ length: 300 }, (_, i) => `Customer ${pad(i, 3)} Ltd`),
    ...Array.from({ length: 80 }, (_, i) => `Vendor ${pad(i, 3)} Co`),
    "Café Zoë",
    "श्री गणेश ट्रेडर्स",
  ],
  "product.product": [
    ...Array.from({ length: 6 }, (_, i) => `Bench Pump ${i + 1}`),
    ...Array.from({ length: 12 }, (_, i) => `Bench Part ${pad(i + 1, 2)}`),
  ],
  "sale.order": ["S00012"],
};

/** Evaluates the prefix domains the lookup sends, the way Odoo does. */
const matches = (domain: Json[], name: string): boolean => {
  const stack: boolean[] = [];
  for (const term of [...domain].reverse()) {
    if (Array.isArray(term)) {
      const [field, operator, value] = term;
      const hit =
        field === "partner_id"
          ? false
          : operator === "="
            ? name === value
            : name.toLowerCase().includes(String(value).toLowerCase());
      stack.push(hit);
      continue;
    }
    const [one = false, two = false] = [stack.pop(), stack.pop()];
    stack.push(term === "|" ? one || two : one && two);
  }
  return stack.every(Boolean);
};

const fakeClient = (refuse?: string) => {
  const calls: string[] = [];
  const client: OdooClient = {
    version: 20,
    uid: 5,
    call: async ({ model, method, args }) => {
      calls.push(`${model} ${method}`);
      if (model === refuse) throw new Error("no rights");
      const text = { type: "char", string: "Name" };
      if (method === "fields_get")
        return {
          name: text,
          display_name: text,
          partner_id: {
            type: "many2one",
            string: "Customer",
            relation: "res.partner",
          },
          bank_id: { type: "many2one", string: "Bank", relation: "res.bank" },
        };
      const domain = Array.isArray(args?.domain) ? args.domain : [];
      const found = (names[model] ?? []).flatMap((name, index) =>
        matches(domain, name)
          ? [{ id: index + 1, name, display_name: name }]
          : [],
      );
      return method === "search_count"
        ? found.length
        : found.slice(0, Number(args?.limit ?? 20));
    },
  };
  return { client, calls };
};
const closest = async (model: string, typed: string) => {
  const { closest: list } = await closestNames(
    fakeClient().client,
    model,
    typed,
  );
  return list.map(({ name }) => name);
};

describe("closestNames", () => {
  it.each([
    ["res.partner", "customer 12", "Customer 012 Ltd"],
    ["res.partner", "Custmer 045", "Customer 045 Ltd"],
    ["res.partner", "cutsomer 45", "Customer 045 Ltd"],
    ["res.partner", "vendor37", "Vendor 037 Co"],
    ["res.partner", "Vendor 037 Company", "Vendor 037 Co"],
    ["res.partner", "cafe zoe", "Café Zoë"],
    ["res.partner", "गणेश ट्रेडर्स", "श्री गणेश ट्रेडर्स"],
    ["product.product", "Bench Part3", "Bench Part 03"],
    ["product.product", "bench pmp 3", "Bench Pump 3"],
    ["product.product", "pump bench 2", "Bench Pump 2"],
    ["product.product", "benchpump 4", "Bench Pump 4"],
  ])("in %s finds %s as %s first", async (model, typed, expected) => {
    expect((await closest(model, typed))[0]).toBe(expected);
  });

  it.each([
    ["res.partner", "customer 12", true],
    ["res.partner", "vendor37", true],
    ["res.partner", "Customer 01", false],
    ["product.product", "Bench Pump", false],
    ["product.product", "Bench Pump 9", false],
  ])("in %s takes %s for one record: %s", async (model, typed, isClear) => {
    const found = await closestNames(fakeClient().client, model, typed);
    expect(found.isClear).toBe(isClear);
    expect(found.closest.length).toBeGreaterThan(isClear ? 0 : 1);
  });

  it("offers nothing when no name is near", async () => {
    expect(await closest("res.partner", "Zebra Holdings")).toEqual([]);
    expect(await closest("res.partner", "%")).toEqual([]);
  });
});

describe("typed names in a search", () => {
  const search = (domain: Json[], refuse?: string) =>
    searchRecords(fakeClient(refuse).client, { model: "sale.order", domain });

  it("come back with the closest customers when nothing matches", async () => {
    for (const domain of [
      [["partner_id", "ilike", "vendor37"]],
      [["partner_id.name", "=", "vendor37"]],
      [["partner_id.display_name", "in", ["vendor37"]]],
    ]) {
      const { total, typedNames } = await search(domain);
      expect(total).toBe(0);
      expect(typedNames?.[0]).toMatchObject({
        typed: "vendor37",
        model: "res.partner",
        closest: [{ id: 338, name: "Vendor 037 Co" }],
      });
    }
  });

  it("offers the right one next to names that merely contain the text", async () => {
    const { total, typedNames } = await searchRecords(fakeClient().client, {
      model: "res.partner",
      domain: [["name", "ilike", "customer 12"]],
    });
    expect(total).toBe(10);
    expect(typedNames?.[0]?.closest[0]?.name).toBe("Customer 012 Ltd");
  });

  it("needs no second lookup when the name is right", async () => {
    const { client, calls } = fakeClient();
    const found = await searchRecords(client, {
      model: "res.partner",
      domain: [["name", "=", "Vendor 037 Co"]],
    });
    expect(found.typedNames).toBeUndefined();
    expect(calls).toHaveLength(3);
  });

  it("warns a total of zero the same way", async () => {
    const { count, typedNames } = await totalRecords(fakeClient().client, {
      model: "sale.order",
      domain: [["partner_id.name", "=", "Custmer 045"]],
    });
    expect(count).toBe(0);
    expect(typedNames?.[0]?.closest[0]?.name).toBe("Customer 045 Ltd");
  });

  it("costs a plain total nothing extra", async () => {
    const { client, calls } = fakeClient();
    await totalRecords(client, {
      model: "sale.order",
      domain: [["state", "=", "sale"]],
    });
    expect(calls).toEqual(["sale.order search_count"]);
  });

  it("leaves ids, other fields, exclusions and unknown models alone", async () => {
    for (const domain of [
      [["partner_id", "=", 12]],
      [["state", "=", "sale"]],
      [["partner_id", "!=", "vendor37"]],
      [["bank_id", "ilike", "vendor37"]],
    ])
      expect((await search(domain)).typedNames).toBeUndefined();
  });

  it("still answers when the lookup is refused", async () => {
    const found = await search(
      [["partner_id", "ilike", "vendor37"]],
      "res.partner",
    );
    expect(found).toMatchObject({ total: 0 });
    expect(found.typedNames).toBeUndefined();
  });
});
