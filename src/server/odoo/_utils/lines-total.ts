import "server-only";
import type { Json } from "~/server/clients/odoo/odoo-post";

/** What the lines come to before tax, added up here because an AI gets sums wrong; null when a price is left to Odoo. */
export const linesTotal = (lines: Record<string, Json>[] | null) => {
  if (lines === null || lines.length === 0) return null;
  const amounts = lines.map(
    ({ price_unit: price, product_uom_qty, product_qty }) => {
      const quantity = product_uom_qty ?? product_qty ?? 1;
      return typeof price === "number" && typeof quantity === "number"
        ? Math.round(price * quantity * 100) / 100
        : null;
    },
  );
  const sum = amounts.reduce<number | null>(
    (total, amount) =>
      total === null || amount === null ? null : total + amount,
    0,
  );
  return sum === null ? null : Math.round(sum * 100) / 100;
};
