import "server-only";
import type { Json } from "~/server/clients/odoo/odoo-post";

const unpaid: Json[] = [
  ["state", "=", "posted"],
  ["payment_state", "in", ["not_paid", "partial"]],
];

type ReadyQuestion = {
  about: string;
  model: string;
  domain: (today: string) => Json[];
  sumField?: string;
  /** Amounts in different currencies are never added up. */
  groupBy?: string;
};

/** Whole-company counts and totals people ask for most, which code can look up without the main AI choosing a tool. */
export const readyQuestions = {
  open_leads: {
    about:
      "leads and opportunities still open, meaning not won yet. Not for 'active' or 'all' leads, which include won ones",
    model: "crm.lead",
    domain: () => [["stage_id.is_won", "=", false]],
    sumField: "expected_revenue",
  },
  won_leads: {
    about: "all won leads and opportunities: how many, how much",
    model: "crm.lead",
    domain: () => [["stage_id.is_won", "=", true]],
    sumField: "expected_revenue",
  },
  open_quotations: {
    about: "all quotations not confirmed yet (draft or sent)",
    model: "sale.order",
    domain: () => [["state", "in", ["draft", "sent"]]],
    sumField: "amount_total",
    groupBy: "currency_id",
  },
  confirmed_sales: {
    about: "all confirmed sales orders, over all time",
    model: "sale.order",
    domain: () => [["state", "=", "sale"]],
    sumField: "amount_total",
    groupBy: "currency_id",
  },
  confirmed_purchases: {
    about: "all confirmed purchase orders, over all time",
    model: "purchase.order",
    domain: () => [["state", "=", "purchase"]],
    sumField: "amount_total",
    groupBy: "currency_id",
  },
  overdue_invoices: {
    about: "customer invoices past their due date: how many, still owed",
    model: "account.move",
    domain: (today) => [
      ["move_type", "=", "out_invoice"],
      ...unpaid,
      ["invoice_date_due", "<", today],
    ],
    sumField: "amount_residual",
    groupBy: "currency_id",
  },
  unpaid_invoices: {
    about: "all customer invoices not fully paid, due or not",
    model: "account.move",
    domain: () => [["move_type", "=", "out_invoice"], ...unpaid],
    sumField: "amount_residual",
    groupBy: "currency_id",
  },
  unpaid_bills: {
    about: "all vendor bills not fully paid, due or not",
    model: "account.move",
    domain: () => [["move_type", "=", "in_invoice"], ...unpaid],
    sumField: "amount_residual",
    groupBy: "currency_id",
  },
  late_deliveries: {
    about: "deliveries to customers that are late",
    model: "stock.picking",
    domain: (today) => [
      ["picking_type_code", "=", "outgoing"],
      ["state", "not in", ["draft", "done", "cancel"]],
      ["scheduled_date", "<", today],
    ],
  },
  late_manufacturing: {
    about: "manufacturing orders past their deadline",
    model: "mrp.production",
    domain: (today) => [
      ["state", "in", ["confirmed", "progress"]],
      ["date_deadline", "<", today],
    ],
  },
  timesheet_hours: {
    about: "all hours booked in timesheets, over all time",
    model: "account.analytic.line",
    domain: () => [["project_id", "!=", false]],
    sumField: "unit_amount",
  },
  leave_to_approve: {
    about: "leave requests waiting for approval",
    model: "hr.leave",
    domain: () => [["state", "=", "confirm"]],
    sumField: "number_of_days",
  },
} satisfies Record<string, ReadyQuestion>;

export const readyQuestionOf = (id: string): ReadyQuestion | undefined =>
  Object.entries<ReadyQuestion>(readyQuestions).find(
    ([key]) => key === id,
  )?.[1];
