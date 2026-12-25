import "server-only";

/** What the bot may do with one kind of Odoo record. Odoo's own rights still apply on top. */
export type RecordKind = {
  model: string;
  label: string;
  /** Said to the model, so it picks the right kind and filter. */
  about: string;
  /** Shown by default; names an Odoo version lacks are dropped. */
  fields: readonly string[];
  /** Fields a confirmed change may set. Empty means read only. */
  writable: readonly string[];
  canCreate: boolean;
  /** The lines of an order, given as a list when creating it. */
  lines?: { field: string; writable: readonly string[] };
};

const readOnly = { writable: [], canCreate: false } as const;

export const recordKinds: readonly RecordKind[] = [
  {
    model: "crm.lead",
    label: "Lead or opportunity",
    about:
      "CRM. Won means stage_id.is_won = true; lost ones are archived (active = false).",
    fields: [
      "name",
      "partner_id",
      "user_id",
      "stage_id",
      "expected_revenue",
      "probability",
      "date_deadline",
      "create_date",
    ],
    writable: [
      "name",
      "partner_id",
      "user_id",
      "stage_id",
      "expected_revenue",
      "date_deadline",
      "email_from",
      "phone",
      "contact_name",
      "partner_name",
      "type",
      "priority",
    ],
    canCreate: true,
  },
  {
    model: "res.partner",
    label: "Contact",
    about:
      "Customers, vendors and people. Companies have is_company = true; from Odoo 20 it can't be set, Odoo derives it from the tax number (vat).",
    fields: ["name", "email", "phone", "city", "country_id", "is_company"],
    writable: [
      "name",
      "email",
      "phone",
      "street",
      "street2",
      "city",
      "zip",
      "country_id",
      "state_id",
      "website",
      "is_company",
      "parent_id",
      "vat",
    ],
    canCreate: true,
  },
  {
    model: "sale.order",
    label: "Quotation or sales order",
    about:
      "state: draft and sent are quotations, sale is a confirmed order, cancel is cancelled. New ones are created as draft quotations.",
    fields: [
      "name",
      "partner_id",
      "user_id",
      "date_order",
      "state",
      "amount_untaxed",
      "amount_total",
      "invoice_status",
    ],
    writable: ["partner_id", "client_order_ref", "validity_date", "user_id"],
    canCreate: true,
    lines: {
      field: "order_line",
      writable: ["product_id", "product_uom_qty", "price_unit", "name"],
    },
  },
  {
    model: "purchase.order",
    label: "Request for quotation or purchase order",
    about:
      "state: draft and sent are requests for quotation, purchase is a confirmed order. New ones are created as drafts.",
    fields: [
      "name",
      "partner_id",
      "date_order",
      "date_planned",
      "state",
      "amount_total",
    ],
    writable: ["partner_id", "partner_ref", "date_planned"],
    canCreate: true,
    lines: {
      field: "order_line",
      writable: ["product_id", "product_qty", "price_unit", "name"],
    },
  },
  {
    model: "account.move",
    label: "Invoice or bill",
    about:
      "move_type out_invoice is a customer invoice, in_invoice a vendor bill, out_refund and in_refund credit notes. state draft, posted or cancel. Always filter state = posted unless asked about drafts: a draft also has payment_state not_paid but nobody owes it yet. Unpaid means state = posted and payment_state in not_paid, partial; overdue also needs invoice_date_due before today. amount_residual is what is still owed.",
    fields: [
      "name",
      "partner_id",
      "move_type",
      "state",
      "payment_state",
      "invoice_date",
      "invoice_date_due",
      "amount_total",
      "amount_residual",
      "currency_id",
    ],
    ...readOnly,
  },
  {
    model: "stock.picking",
    label: "Transfer",
    about:
      "picking_type_code outgoing is a delivery, incoming a receipt. Late means state not in done, cancel and scheduled_date before today.",
    fields: [
      "name",
      "partner_id",
      "state",
      "scheduled_date",
      "origin",
      "picking_type_id",
    ],
    writable: ["scheduled_date"],
    canCreate: false,
  },
  {
    model: "product.product",
    label: "Product",
    about:
      "list_price is the sales price, standard_price the cost, default_code the internal reference. qty_available is the stock on hand, virtual_available the forecast; stock can't be set here. A new one is goods unless type = service. To count its stock set is_storable = true; Odoo 17 has detailed_type instead of type and is_storable: consu, product (counted) or service.",
    fields: [
      "display_name",
      "default_code",
      "list_price",
      "qty_available",
      "virtual_available",
    ],
    writable: [
      "name",
      "default_code",
      "barcode",
      "list_price",
      "standard_price",
      "type",
      "detailed_type",
      "is_storable",
      "sale_ok",
      "purchase_ok",
      "description_sale",
    ],
    canCreate: true,
  },
  {
    model: "mrp.production",
    label: "Manufacturing order",
    about:
      "state draft, confirmed, progress, to_close, done or cancel. Late means confirmed or progress with date_deadline before today.",
    fields: [
      "name",
      "product_id",
      "product_qty",
      "state",
      "date_start",
      "date_deadline",
      "date_finished",
    ],
    writable: ["date_start", "product_qty", "bom_id", "product_id"],
    canCreate: true,
  },
  {
    model: "project.project",
    label: "Project",
    about:
      "date is the project's or contract's end date, allocated_hours its budget.",
    fields: ["name", "partner_id", "user_id", "date_start", "date"],
    writable: ["date", "user_id", "allocated_hours"],
    canCreate: false,
  },
  {
    model: "project.task",
    label: "Task",
    about: "user_ids are the people it is assigned to.",
    fields: ["name", "project_id", "user_ids", "stage_id", "date_deadline"],
    writable: [
      "name",
      "project_id",
      "user_ids",
      "stage_id",
      "date_deadline",
      "priority",
    ],
    canCreate: true,
  },
  {
    model: "account.analytic.line",
    label: "Timesheet entry",
    about:
      "Always filter project_id != false: other rows are cost entries. unit_amount is hours.",
    fields: [
      "date",
      "employee_id",
      "project_id",
      "task_id",
      "name",
      "unit_amount",
    ],
    writable: ["date", "project_id", "task_id", "name", "unit_amount"],
    canCreate: true,
  },
  {
    model: "hr.leave",
    label: "Leave request",
    about:
      "state confirm is waiting for approval, validate is approved, refuse is refused. The leave type is holiday_status_id up to Odoo 19 and work_entry_type_id from Odoo 20.",
    fields: [
      "employee_id",
      "holiday_status_id",
      "work_entry_type_id",
      "request_date_from",
      "request_date_to",
      "number_of_days",
      "state",
    ],
    writable: [
      "employee_id",
      "holiday_status_id",
      "work_entry_type_id",
      "request_date_from",
      "request_date_to",
      "name",
    ],
    canCreate: true,
  },
  {
    model: "hr.leave.type",
    label: "Leave type",
    about: "Odoo 17 to 19 only.",
    fields: ["name", "requires_allocation"],
    ...readOnly,
  },
  {
    model: "hr.work.entry.type",
    label: "Leave and work entry type",
    about: "Holds the leave types from Odoo 20.",
    fields: ["name", "code"],
    ...readOnly,
  },
  {
    model: "hr.employee",
    label: "Employee",
    about: "People who work here.",
    fields: ["name", "department_id", "work_email"],
    ...readOnly,
  },
  {
    model: "mailing.mailing",
    label: "Email campaign",
    about: "state done is sent. Rates are percentages.",
    fields: [
      "subject",
      "state",
      "sent_date",
      "delivered",
      "opened_ratio",
      "clicks_ratio",
      "bounced_ratio",
    ],
    ...readOnly,
  },
];

export const recordKindOf = (model: string) =>
  recordKinds.find((kind) => kind.model === model);
