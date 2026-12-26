import { afterAll, describe, expect, it } from "vitest";
import {
  OdooSignInError,
  OdooUnknownOutcomeError,
  OdooUnreachableError,
} from "~/server/clients/odoo/errors";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { signInToOdoo } from "~/server/clients/odoo/odoo-sign-in";
import { applyChange } from "~/server/odoo/apply-change";
import { OdooRecordChangedError, OdooRequestError } from "~/server/odoo/errors";
import {
  type ChangeRequest,
  prepareChange,
} from "~/server/odoo/prepare-change";
import { searchRecords } from "~/server/odoo/read-records";
import { clientOf, database, origin, type Person, version } from "./bench";
import { cutLine } from "./cut-line";

const cleanUp: (() => Promise<Json>)[] = [];
afterAll(async () => {
  for (const undo of cleanUp.reverse()) await undo().catch(() => undefined);
});
const firstId = async (
  person: Person,
  model: string,
  domain: Json[] = [],
  order = "id",
) => {
  const list = await searchRecords(await clientOf(person), {
    model,
    domain,
    order,
    limit: 1,
  });
  return Number(list.records[0]?.id);
};
const run = async (
  person: Person,
  request: ChangeRequest,
  remover = person,
) => {
  const client = await clientOf(person);
  const change = await prepareChange(client, request);
  const result = await applyChange(client, change);
  if (request.operation === "create") {
    const undo = await clientOf(remover);
    cleanUp.push(() =>
      undo.call({
        model: request.model,
        method: "unlink",
        ids: result.ids,
        isWrite: true,
      }),
    );
  }
  return { change, result };
};
const lead = () => firstId("sales", "crm.lead", [["type", "=", "opportunity"]]);
const leaveType = version >= 20 ? "work_entry_type_id" : "holiday_status_id";
const leaveModel = version >= 20 ? "hr.work.entry.type" : "hr.leave.type";

describe(`changes on Odoo ${version}`, () => {
  it("creates a lead", async () => {
    const { result } = await run(
      "sales",
      {
        model: "crm.lead",
        operation: "create",
        values: {
          name: "Live lead",
          type: "opportunity",
          expected_revenue: 1234.5,
        },
      },
      "salesmgr",
    );
    expect(result.different).toEqual([]);
  });
  it("updates a lead, shows before and after, and puts it back", async () => {
    const id = await lead();
    const { change, result } = await run("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { expected_revenue: 777 },
    });
    expect(change.rows[0]?.after).toBe("777");
    expect(result.different).toEqual([]);
    const old = change.before[0]?.values ?? {};
    const back = await run("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: old,
    });
    expect(back.change.rows[0]?.before).toBe("777");
  });
  it("creates a quotation with lines", async () => {
    const partner = await firstId("sales", "res.partner", [
      ["name", "like", "Customer 00"],
    ]);
    const product = await firstId("sales", "product.product", [
      ["name", "like", "Bench Pump"],
    ]);
    const { change, result } = await run(
      "sales",
      {
        model: "sale.order",
        operation: "create",
        values: { partner_id: partner },
        lines: [
          { product_id: product, product_uom_qty: 2 },
          { product_id: product, product_uom_qty: 3 },
        ],
      },
      "salesmgr",
    );
    expect(result.different).toEqual([]);
    expect(change.rows[0]?.after).toMatch(/^Customer 00/);
  });
  it("creates a product whose stock is counted, then changes its price", async () => {
    const { result } = await run("salesmgr", {
      model: "product.product",
      operation: "create",
      values: {
        name: "Live valve",
        default_code: "LIVE-1",
        list_price: 12.5,
        ...(version >= 18
          ? { type: "consu", is_storable: true }
          : { detailed_type: "product" }),
      },
    });
    expect(result.different).toEqual([]);
    const { change } = await run("salesmgr", {
      model: "product.product",
      operation: "update",
      ids: result.ids,
      values: { list_price: 14 },
    });
    expect(change.rows[0]).toMatchObject({ after: "14" });
  });
  it("refuses a new product to somebody without that right in Odoo", async () => {
    await expect(
      run("employee", {
        model: "product.product",
        operation: "create",
        values: { name: "Not allowed" },
      }),
    ).rejects.toThrow();
  });
  it("creates a request for quotation with lines", async () => {
    const partner = await firstId("planner", "res.partner", [
      ["name", "like", "Vendor 00"],
    ]);
    const product = await firstId("planner", "product.product", [
      ["name", "like", "Bench Part"],
    ]);
    const { result } = await run("planner", {
      model: "purchase.order",
      operation: "create",
      values: { partner_id: partner },
      lines: [{ product_id: product, product_qty: 5 }],
    });
    expect(result.different).toEqual([]);
  });
  it("creates a manufacturing order", async () => {
    const product = await firstId("planner", "product.product", [
      ["name", "like", "Bench Pump"],
    ]);
    const { result } = await run("planner", {
      model: "mrp.production",
      operation: "create",
      values: { product_id: product, product_qty: 4 },
    });
    expect(result.different).toEqual([]);
  });
  it("creates a task and a timesheet entry", async () => {
    const project = await firstId("employee", "project.project", [
      ["name", "like", "rollout"],
    ]);
    const task = await run(
      "employee",
      {
        model: "project.task",
        operation: "create",
        values: { name: "Live task", project_id: project },
      },
      "hr",
    );
    const entry = await run("employee", {
      model: "account.analytic.line",
      operation: "create",
      values: {
        name: "Live work",
        project_id: project,
        task_id: task.result.ids[0] ?? 0,
        unit_amount: 1.5,
        date: "2026-12-23",
      },
    });
    expect([...task.result.different, ...entry.result.different]).toEqual([]);
  });
  it("creates an employee's own leave request", async () => {
    const type = await firstId("employee", leaveModel, [
      ["name", "like", "Sick Leave (bench)"],
    ]);
    const { change, result } = await run("employee", {
      model: "hr.leave",
      operation: "create",
      values: {
        [leaveType]: type,
        request_date_from: "2027-02-02",
        request_date_to: "2027-02-02",
      },
    });
    expect(result.different).toEqual([]);
    expect(change.rows.map((row) => row.after)).toContain("Femi Staff");
  });
});

describe(`refusals on Odoo ${version}`, () => {
  const refuse = (person: Person, request: ChangeRequest) =>
    expect(
      clientOf(person).then((client) => prepareChange(client, request)),
    ).rejects.toBeInstanceOf(OdooRequestError);

  // Odoo 19 crashes on such a request instead of saying what is missing.
  it("a leave request without its type", async () => {
    await refuse("employee", {
      model: "hr.leave",
      operation: "create",
      values: {
        request_date_from: "2027-02-03",
        request_date_to: "2027-02-03",
      },
    });
  });
  it("another salesperson's lead", async () => {
    const other = await firstId("salesmgr", "crm.lead", [
      ["user_id.name", "=", "Rep 2"],
    ]);
    expect(other).toBeGreaterThan(0);
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [other],
      values: { expected_revenue: 0 },
    });
  });
  it("decimal ids, text ids and decimal links", async () => {
    const id = await lead();
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id + 0.5],
      values: { name: "x" },
    });
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { partner_id: 10.5 },
    });
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { partner_id: "10" },
    });
  });
  it("a contact that doesn't exist", async () => {
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [await lead()],
      values: { partner_id: 99_999_999 },
    });
  });
  it("more than ten records", async () => {
    await refuse("salesmgr", {
      model: "crm.lead",
      operation: "update",
      ids: Array.from({ length: 11 }, (_, i) => i + 1),
      values: { priority: "1" },
    });
  });
  it("invoices, users, unknown fields and states", async () => {
    const id = await lead();
    await refuse("accountant", {
      model: "account.move",
      operation: "update",
      ids: [1],
      values: { state: "draft" },
    });
    await refuse("salesmgr", {
      model: "res.users",
      operation: "update",
      ids: [2],
      values: { name: "x" },
    });
    await refuse("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { active: false },
    });
    await refuse("planner", {
      model: "purchase.order",
      operation: "update",
      ids: [1],
      values: { state: "purchase" },
    });
  });
  it("a record that changed after the proposal", async () => {
    const id = await lead();
    const client = await clientOf("sales");
    const stale = await prepareChange(client, {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { expected_revenue: 1 },
    });
    const { change } = await run("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { expected_revenue: 555 },
    });
    await expect(applyChange(client, stale)).rejects.toBeInstanceOf(
      OdooRecordChangedError,
    );
    await run("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: change.before[0]?.values ?? {},
    });
  });
  it("a wrong key, another person's login and a dead server", async () => {
    const bad = {
      origin,
      database,
      login: "sales@bench.test",
      apiKey: "0".repeat(40),
    };
    await expect(signInToOdoo(bad)).rejects.toBeInstanceOf(OdooSignInError);
    const { seed } = await import("./bench");
    await expect(
      signInToOdoo({ ...bad, login: "hr@bench.test", apiKey: seed.keys.sales }),
    ).rejects.toBeInstanceOf(OdooSignInError);
    await expect(
      signInToOdoo({ ...bad, origin: "http://127.0.0.1:9" }),
    ).rejects.toBeInstanceOf(OdooUnreachableError);
  });
});

describe(`a line cut during a write on Odoo ${version}`, () => {
  it("finds the change when Odoo had saved it", async () => {
    const id = await lead();
    const line = await cutLine("after");
    const client = await clientOf("sales", line.origin);
    const change = await prepareChange(client, {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { expected_revenue: 4321 },
    });
    await expect(applyChange(client, change)).resolves.toEqual({
      ids: [id],
      different: [],
      checked: true,
    });
    expect(line.seen.writes).toBe(1);
    await line.close();
    await run("sales", {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: change.before[0]?.values ?? {},
    });
  });
  it("says it is unsure and never repeats when nothing was saved", async () => {
    const id = await lead();
    const line = await cutLine("before");
    const client = await clientOf("sales", line.origin);
    const change = await prepareChange(client, {
      model: "crm.lead",
      operation: "update",
      ids: [id],
      values: { expected_revenue: 8765 },
    });
    await expect(applyChange(client, change)).rejects.toBeInstanceOf(
      OdooUnknownOutcomeError,
    );
    const create = await prepareChange(client, {
      model: "crm.lead",
      operation: "create",
      values: { name: "Never saved" },
    });
    await expect(applyChange(client, create)).rejects.toBeInstanceOf(
      OdooUnknownOutcomeError,
    );
    expect(line.seen.writes).toBe(2);
    await line.close();
    const left = await searchRecords(await clientOf("salesmgr"), {
      model: "crm.lead",
      domain: [
        "|",
        ["name", "=", "Never saved"],
        ["expected_revenue", "=", 8765],
      ],
    });
    expect(left.total).toBe(0);
  });
});
