import "server-only";
import { z } from "zod";
import { plainText } from "~/server/alerts/_utils/plain-text";
import type { Finding } from "~/server/alerts/alert-findings.schema";
import type { AlertKindId } from "~/server/alerts/alert-kinds.schema";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { totalRecords } from "~/server/odoo/read-records";

const rows = z.array(z.record(z.string(), z.json()));
type Row = z.infer<typeof rows>[number];
/** Dates (yyyy-mm-dd) as the person's calendar has them; `ahead` and `ago` move by days. */
export type Days = { today: string; shifted: (days: number) => string };

const examplesShown = 3;
const rulesPerPage = 1000;

const nameOf = (value: Json | undefined) =>
  plainText(Array.isArray(value) ? value[1] : value);

const listCheck = async (
  client: OdooClient,
  input: {
    model: string;
    domain: Json[];
    fields: string[];
    order: string;
    describe: (row: Row) => string;
  },
) => {
  const { model, domain, fields, order } = input;
  const [count, first] = await Promise.all([
    client.call({ model, method: "search_count", args: { domain } }),
    client.call({
      model,
      method: "search_read",
      args: { domain, fields, order, limit: examplesShown },
    }),
  ]);
  return {
    count: z.number().int().parse(count),
    amounts: [],
    examples: rows.parse(first).map(input.describe),
  };
};

const money = (value: number) =>
  value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const invoiceCheck = async (
  client: OdooClient,
  type: "out_invoice" | "in_invoice",
  dueBefore: string,
) => {
  const domain = [
    ["move_type", "=", type],
    ["state", "=", "posted"],
    ["payment_state", "in", ["not_paid", "partial"]],
    ["invoice_date_due", "<", dueBefore],
  ];
  const [list, byCurrency] = await Promise.all([
    listCheck(client, {
      model: "account.move",
      domain,
      fields: ["name", "partner_id", "invoice_date_due"],
      order: "invoice_date_due, id",
      describe: (row) =>
        `${nameOf(row.name)}, ${nameOf(row.partner_id)}, due ${nameOf(row.invoice_date_due)}`,
    }),
    // Amounts in different currencies are never added up.
    totalRecords(client, {
      model: "account.move",
      domain,
      sumField: "amount_residual",
      groupBy: "currency_id",
    }),
  ]);
  const amounts = (byCurrency.groups ?? []).map(
    (group) => `${plainText(group.group)} ${money(group.sum ?? 0)}`,
  );
  return { ...list, amounts };
};

// The forecast is computed by Odoo and can't be searched, so all rules are read, page by page, and compared here.
const reorderingRules = async (
  client: OdooClient,
  afterId = 0,
): Promise<Row[]> => {
  const page = rows.parse(
    await client.call({
      model: "stock.warehouse.orderpoint",
      method: "search_read",
      args: {
        domain: [["id", ">", afterId]],
        fields: ["product_id", "product_min_qty", "qty_forecast"],
        order: "id",
        limit: rulesPerPage,
      },
    }),
  );
  return page.length < rulesPerPage
    ? page
    : [...page, ...(await reorderingRules(client, Number(page.at(-1)?.id)))];
};

const lowStock = async (client: OdooClient) => {
  const rules = await reorderingRules(client);
  const low = rules
    .map((rule) => ({
      name: nameOf(rule.product_id),
      minimum: Number(rule.product_min_qty),
      forecast: Number(rule.qty_forecast),
    }))
    .filter(({ minimum, forecast }) => forecast < minimum)
    .sort((a, b) => a.forecast - a.minimum - (b.forecast - b.minimum));
  return {
    count: low.length,
    amounts: [],
    examples: low
      .slice(0, examplesShown)
      .map(
        ({ name, minimum, forecast }) =>
          `${name}, forecast ${forecast}, minimum ${minimum}`,
      ),
  };
};

const contractsEnding = (client: OdooClient, days: Days) => {
  const range = (field: string): Json[] => [
    [field, ">=", days.today],
    [field, "<=", days.shifted(30)],
  ];
  // From Odoo 19 a contract's dates live on the employee.
  return client.version >= 19
    ? listCheck(client, {
        model: "hr.employee",
        domain: range("contract_date_end"),
        fields: ["name", "contract_date_end"],
        order: "id",
        describe: (row) =>
          `${nameOf(row.name)}, ends ${nameOf(row.contract_date_end)}`,
      })
    : listCheck(client, {
        model: "hr.contract",
        domain: [["state", "=", "open"], ...range("date_end")],
        fields: ["employee_id", "date_end"],
        order: "date_end, id",
        describe: (row) =>
          `${nameOf(row.employee_id)}, ends ${nameOf(row.date_end)}`,
      });
};

type Check = (client: OdooClient, days: Days) => Promise<Omit<Finding, "kind">>;

/** Every check only reads, with the person's own login. */
export const alertChecks: Record<AlertKindId, Check> = {
  overdue_invoices: (client, days) =>
    invoiceCheck(client, "out_invoice", days.today),
  bills_due: (client, days) =>
    invoiceCheck(client, "in_invoice", days.shifted(8)),
  stalled_leads: (client, days) =>
    listCheck(client, {
      model: "crm.lead",
      domain: [
        ["type", "=", "opportunity"],
        ["stage_id.is_won", "=", false],
        ["date_last_stage_update", "<", days.shifted(-30)],
      ],
      fields: ["name", "stage_id", "date_last_stage_update"],
      order: "expected_revenue desc, id",
      describe: (row) =>
        `${nameOf(row.name)}, in ${nameOf(row.stage_id)} since ${nameOf(row.date_last_stage_update).slice(0, 10)}`,
    }),
  late_deliveries: (client, days) =>
    listCheck(client, {
      model: "stock.picking",
      domain: [
        ["picking_type_code", "=", "outgoing"],
        ["state", "not in", ["draft", "done", "cancel"]],
        ["scheduled_date", "<", days.today],
      ],
      fields: ["name", "partner_id", "scheduled_date"],
      order: "scheduled_date, id",
      describe: (row) =>
        `${nameOf(row.name)}, ${nameOf(row.partner_id)}, planned ${nameOf(row.scheduled_date).slice(0, 10)}`,
    }),
  late_manufacturing: (client, days) =>
    listCheck(client, {
      model: "mrp.production",
      domain: [
        ["state", "in", ["confirmed", "progress", "to_close"]],
        ["date_deadline", "<", days.today],
      ],
      fields: ["name", "product_id", "date_deadline"],
      order: "date_deadline, id",
      describe: (row) =>
        `${nameOf(row.name)}, ${nameOf(row.product_id)}, deadline ${nameOf(row.date_deadline).slice(0, 10)}`,
    }),
  low_stock: lowStock,
  contracts_ending: contractsEnding,
};
