import type { Json } from "~/server/clients/odoo/odoo-post";
import { z } from "zod";
import { clientOf, type Person } from "./bench";

const ids = z.array(z.number().int().positive()).min(1);
const undo: (() => Promise<unknown>)[] = [];

const create = async (
  person: Person,
  model: string,
  values: Record<string, Json>,
) => {
  const client = await clientOf(person);
  const [id = 0] = ids.parse(
    await client.call({
      model,
      method: "create",
      args: { vals_list: [values] },
      isWrite: true,
    }),
  );
  undo.push(async () => {
    if (model === "purchase.order")
      await client.call({ model, method: "button_cancel", ids: [id] });
    await client.call({ model, method: "unlink", ids: [id], isWrite: true });
  });
  return id;
};

const idOf = async (person: Person, model: string, name: string) => {
  const client = await clientOf(person);
  const found = z.array(z.object({ id: z.number(), display_name: z.string() }));
  const rows = found.parse(
    await client.call({
      model,
      method: "search_read",
      args: { domain: [["name", "ilike", name]], fields: ["display_name"] },
    }),
  );
  return (wanted: string) => {
    const row = rows.find(({ display_name }) => display_name === wanted);
    if (row === undefined) throw new Error(`${wanted} is missing`);
    return row.id;
  };
};

const attribute = async (name: string, values: string[]) => {
  const id = await create("salesmgr", "product.attribute", { name });
  const client = await clientOf("salesmgr");
  const valueIds = ids.parse(
    await client.call({
      model: "product.attribute.value",
      method: "create",
      args: {
        vals_list: values.map((value) => ({ name: value, attribute_id: id })),
      },
      isWrite: true,
    }),
  );
  return [0, 0, { attribute_id: id, value_ids: [[6, 0, valueIds]] }];
};

/** Products that differ only in size and material, and the orders the bills and invoices belong to. */
export const createDocumentRecords = async () => {
  await create("salesmgr", "product.template", {
    name: "Live U Clamp",
    attribute_line_ids: [
      await attribute("Live size", ["25 MM", "32 MM", "40 MM", "2''"]),
      await attribute("Live material", ["GI", "SS"]),
    ],
  });
  for (const name of [
    "Live End Cap 2'' CPVC",
    "Live Ball Valve 1'' Brass",
    "Live Ball Valve 1.1/2'' Brass",
    "Live Reducer 3'' X 2.1/2'' CPVC",
  ])
    await create("salesmgr", "product.product", { name });
  const product = await idOf("salesmgr", "product.product", "Live ");
  const partner = await idOf("salesmgr", "res.partner", "0");
  const line = (
    name: string,
    quantity: string,
    count: number,
    price: number,
  ) => [
    0,
    0,
    { product_id: product(name), [quantity]: count, price_unit: price },
  ];
  const buy = (vendor: string, reference: string, lines: Json[]) =>
    create("planner", "purchase.order", {
      partner_id: partner(vendor),
      partner_ref: reference,
      order_line: lines,
    });
  const sell = (customer: string, reference: string, lines: Json[]) =>
    create("salesmgr", "sale.order", {
      partner_id: partner(customer),
      client_order_ref: reference,
      order_line: lines,
    });
  await buy("Vendor 037 Co", "VQ-3307", [
    line("Live U Clamp (25 MM, GI)", "product_qty", 130, 15.2),
    line("Live Reducer 3'' X 2.1/2'' CPVC", "product_qty", 4, 140),
  ]);
  await buy("Vendor 041 Co", "VQ-3318", [
    line("Live Ball Valve 1'' Brass", "product_qty", 12, 512.5),
    line("Live End Cap 2'' CPVC", "product_qty", 40, 61),
  ]);
  await sell("Customer 045 Ltd", "PO-2350", [
    line("Live U Clamp (32 MM, GI)", "product_uom_qty", 90, 22),
    line("Live End Cap 2'' CPVC", "product_uom_qty", 20, 64),
  ]);
  await sell("Customer 088 Ltd", "PO-2361", [
    line("Live U Clamp (40 MM, GI)", "product_uom_qty", 60, 29),
    line("Live Ball Valve 1'' Brass", "product_uom_qty", 5, 640),
  ]);
  return { product };
};

/** Newest first, so that nothing is still in use. A leftover would shift other tests' counts, so it fails here. */
export const removeDocumentRecords = async () => {
  for (const step of undo.reverse()) await step();
};
