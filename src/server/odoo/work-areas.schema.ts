export const workAreaIds = [
  "crm",
  "sales",
  "purchase",
  "invoicing",
  "stock",
  "manufacturing",
  "projects",
  "people",
  "marketing",
] as const;
export type WorkAreaId = (typeof workAreaIds)[number];

/** The parts of a business, each with the Odoo records its questions need. */
export const workAreas: Record<
  WorkAreaId,
  { about: string; models: readonly string[] }
> = {
  crm: {
    about: "Leads, opportunities, pipeline, won and lost deals, contacts",
    models: ["crm.lead", "res.partner"],
  },
  sales: {
    about: "Quotations and sales orders to customers",
    models: ["sale.order", "res.partner", "product.product"],
  },
  purchase: {
    about: "Requests for quotation and purchase orders to vendors",
    models: ["purchase.order", "res.partner", "product.product"],
  },
  invoicing: {
    about: "Customer invoices, vendor bills, what is owed, paid or overdue",
    models: ["account.move", "res.partner"],
  },
  stock: {
    about: "Stock on hand, forecast, deliveries, receipts and transfers",
    models: ["stock.picking", "product.product", "res.partner"],
  },
  manufacturing: {
    about: "Manufacturing orders and production",
    models: ["mrp.production", "product.product"],
  },
  projects: {
    about: "Projects, tasks and timesheets (hours worked)",
    models: [
      "project.project",
      "project.task",
      "account.analytic.line",
      "hr.employee",
    ],
  },
  people: {
    about: "Employees, leave and time off",
    models: ["hr.leave", "hr.leave.type", "hr.work.entry.type", "hr.employee"],
  },
  marketing: {
    about: "Email campaigns and their results",
    models: ["mailing.mailing"],
  },
};
