import { afterAll, describe, expect, it } from "vitest";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { applyChange } from "~/server/odoo/apply-change";
import { OdooRequestError } from "~/server/odoo/errors";
import { prepareChange } from "~/server/odoo/prepare-change";
import { clientOf, type Person, version } from "./bench";
import { changeAndUndo, firstRecord } from "./bench-changes";

const cleanUp: (() => Promise<Json>)[] = [];
afterAll(async () => {
  for (const undo of cleanUp.reverse()) await undo().catch(() => undefined);
});
const create = async (
  person: Person,
  model: string,
  values: Record<string, string | number | boolean>,
  remover = person,
) => {
  const client = await clientOf(person);
  const change = await prepareChange(client, {
    model,
    operation: "create",
    values,
  });
  const { ids, different } = await applyChange(client, change);
  const undo = await clientOf(remover);
  cleanUp.push(() =>
    undo.call({ model, method: "unlink", ids, isWrite: true }),
  );
  expect(different).toEqual([]);
  return ids[0] ?? 0;
};

describe(`every area's changes on Odoo ${version}`, () => {
  it("CRM: a lead from new to won, with a new contact", async () => {
    const client = await clientOf("salesmgr");
    const partner = await create("salesmgr", "res.partner", {
      name: "Live Contact Ltd",
      email: "live@example.com",
      // Odoo 20 works it out from the tax number.
      ...(version < 20 && { is_company: true }),
    });
    const id = await create("salesmgr", "crm.lead", {
      name: "Live cycle",
      type: "opportunity",
      partner_id: partner,
      expected_revenue: 900,
    });
    const won = Number(
      (
        await client
          .call({
            model: "crm.stage",
            method: "search_read",
            args: { domain: [["is_won", "=", true]], fields: ["id"], limit: 1 },
          })
          .then((rows) => (Array.isArray(rows) ? rows : []))
      ).map((row) =>
        row !== null && typeof row === "object" && "id" in row ? row.id : 0,
      )[0],
    );
    const { different } = await applyChange(
      client,
      await prepareChange(client, {
        model: "crm.lead",
        operation: "update",
        ids: [id],
        values: { stage_id: won, priority: "2" },
      }),
    );
    expect(different).toEqual([]);
    expect(
      await client.call({
        model: "crm.lead",
        method: "search_count",
        args: {
          domain: [
            ["id", "=", id],
            ["stage_id.is_won", "=", true],
          ],
        },
      }),
    ).toBe(1);
  });
  it("contacts: city and phone", async () => {
    const id = await firstRecord("salesmgr", "res.partner", [
      ["name", "like", "Customer 01"],
    ]);
    const { different, rows } = await changeAndUndo(
      "salesmgr",
      "res.partner",
      id,
      { city: "Pune", phone: "+91 20 5550 1234" },
    );
    expect(different).toEqual([]);
    expect(rows).toHaveLength(2);
  });
  it("sales: the reference and validity of a quotation", async () => {
    const id = await firstRecord("sales", "sale.order", [
      ["state", "=", "draft"],
    ]);
    const { different } = await changeAndUndo("sales", "sale.order", id, {
      client_order_ref: "PO-LIVE",
      validity_date: "2027-03-31",
    });
    expect(different).toEqual([]);
  });
  it("purchase: the vendor's reference", async () => {
    const id = await firstRecord("planner", "purchase.order", [
      ["state", "=", "draft"],
    ]);
    const { different } = await changeAndUndo("planner", "purchase.order", id, {
      partner_ref: "V-LIVE",
    });
    expect(different).toEqual([]);
  });
  it("stock: a delivery moved to another day", async () => {
    const id = await firstRecord("planner", "stock.picking", [
      ["picking_type_code", "=", "outgoing"],
      ["state", "in", ["confirmed", "assigned"]],
    ]);
    const { different } = await changeAndUndo("planner", "stock.picking", id, {
      scheduled_date: "2027-01-15 10:00:00",
    });
    expect(different).toEqual([]);
  });
  it("manufacturing: the quantity of a draft order", async () => {
    const id = await firstRecord("planner", "mrp.production", [
      ["state", "=", "draft"],
    ]);
    const { different } = await changeAndUndo("planner", "mrp.production", id, {
      product_qty: 21,
    });
    expect(different).toEqual([]);
  });
  it("projects: a task's deadline and a timesheet's hours", async () => {
    const task = await firstRecord("employee", "project.task", [
      ["user_ids.name", "=", "Femi Staff"],
    ]);
    const moved = await changeAndUndo("employee", "project.task", task, {
      priority: "1",
    });
    const entry = await firstRecord("employee", "account.analytic.line", [
      ["project_id", "!=", false],
      ["employee_id.name", "=", "Femi Staff"],
      // Odoo refuses changes to the entries it made from time off.
      ["name", "=", "Bench work"],
    ]);
    const hours = await changeAndUndo(
      "employee",
      "account.analytic.line",
      entry,
      { unit_amount: 2.25 },
    );
    expect([...moved.different, ...hours.different]).toEqual([]);
  });
  it("leave: new dates for one's own waiting request", async () => {
    const type = await firstRecord(
      "employee",
      version >= 20 ? "hr.work.entry.type" : "hr.leave.type",
      [["name", "like", "Sick Leave (bench)"]],
    );
    const id = await create("employee", "hr.leave", {
      [version >= 20 ? "work_entry_type_id" : "holiday_status_id"]: type,
      request_date_from: "2027-02-09",
      request_date_to: "2027-02-09",
    });
    const { different } = await changeAndUndo("employee", "hr.leave", id, {
      request_date_to: "2027-02-10",
    });
    expect(different).toEqual([]);
  });
  it("invoicing, products and campaigns: never changed", async () => {
    const tries: [Person, string, Record<string, string | number>][] = [
      ["accountant", "account.move", { invoice_date_due: "2027-01-01" }],
      ["planner", "product.product", { list_price: 1 }],
      ["salesmgr", "mailing.mailing", { subject: "x" }],
      ["hr", "hr.employee", { name: "x" }],
    ];
    for (const [person, model, values] of tries) {
      const id = await firstRecord(person, model);
      await expect(
        clientOf(person).then((client) =>
          prepareChange(client, {
            model,
            operation: "update",
            ids: [id],
            values,
          }),
        ),
      ).rejects.toBeInstanceOf(OdooRequestError);
    }
  });
});
