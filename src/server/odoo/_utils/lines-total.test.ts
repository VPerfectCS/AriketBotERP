import { describe, expect, it } from "vitest";
import { linesTotal } from "~/server/odoo/_utils/lines-total";

describe("linesTotal", () => {
  it("adds up sales and purchase lines, to the cent", () => {
    expect(
      linesTotal([
        { product_qty: 12, price_unit: 512.5 },
        { product_qty: 48, price_unit: 61 },
      ]),
    ).toBe(9078);
    expect(
      linesTotal([
        { product_uom_qty: 3, price_unit: 0.1 },
        { price_unit: 0.2 },
      ]),
    ).toBe(0.5);
  });

  it("says nothing when a price is left to Odoo, or there are no lines", () => {
    expect(
      linesTotal([{ product_qty: 2, price_unit: 5 }, { product_qty: 1 }]),
    ).toBeNull();
    expect(linesTotal(null)).toBeNull();
    expect(linesTotal([])).toBeNull();
  });
});
