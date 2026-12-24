import { z } from "zod";

export const alertKindIds = [
  "overdue_invoices",
  "bills_due",
  "stalled_leads",
  "late_deliveries",
  "late_manufacturing",
  "low_stock",
  "contracts_ending",
] as const;
export const alertKindId = z.enum(alertKindIds);
export type AlertKindId = (typeof alertKindIds)[number];

/** What a person can be told about. Safe for the browser. */
export const alertKinds: Record<AlertKindId, { name: string; about: string }> =
  {
    overdue_invoices: {
      name: "Overdue invoices",
      about: "Customer invoices past their due date and not fully paid.",
    },
    bills_due: {
      name: "Bills due",
      about: "Vendor bills to pay within 7 days, or already late.",
    },
    stalled_leads: {
      name: "Stalled opportunities",
      about: "Open opportunities in the same stage for more than 30 days.",
    },
    late_deliveries: {
      name: "Late deliveries",
      about: "Deliveries to customers planned before today and not done.",
    },
    late_manufacturing: {
      name: "Late manufacturing orders",
      about: "Confirmed manufacturing orders past their deadline.",
    },
    low_stock: {
      name: "Low stock",
      about: "Products forecast below the minimum of their reordering rule.",
    },
    contracts_ending: {
      name: "Contracts ending",
      about: "Employee contracts that end within 30 days.",
    },
  };
