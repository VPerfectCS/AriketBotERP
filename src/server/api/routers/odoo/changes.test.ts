import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { OdooAccessError } from "~/server/clients/odoo/errors";
import { odooTools } from "~/server/odoo/odoo-tools";
import { createFakeOdoo, fakeOdooLogin } from "~/server/testing/fake-odoo";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

vi.mock("~/server/clients/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) => createTestCaller({ db, userId }).odoo;
const fake: { odoo: ReturnType<typeof createFakeOdoo> } = {
  odoo: createFakeOdoo(),
};
const bot = { id: "bot-1", ownerId: "one" };
const tools = (canPropose = true) =>
  odooTools({ db, bot, canPropose, now: () => new Date() });

const propose = async (values: Record<string, string | number>) => {
  await tools().odoo_propose_change?.execute?.(
    { model: "crm.lead", operation: "update", ids: [7], values },
    { toolCallId: "call-1", messages: [], context: undefined },
  );
  const { id } = await db.odooChange.findFirstOrThrow({
    orderBy: { createdAt: "desc" },
  });
  return id;
};
const revenue = () => fake.odoo.leads.get(7)?.expected_revenue;

beforeEach(async () => {
  await testDatabase.reset();
  fake.odoo = createFakeOdoo();
  vi.stubGlobal("fetch", fake.odoo.fetch);
  await db.user.createMany({
    data: ["one", "two"].map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
    })),
  });
  await db.bot.create({
    data: { ...bot, name: "A", nameKey: "a", palette: "teal", shape: "ghost" },
  });
  await as("one").connections.add(fakeOdooLogin);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await testDatabase.close();
});

describe("rights before a card", () => {
  const options = { toolCallId: "c", messages: [], context: undefined };
  const lead = { model: "crm.lead", operation: "update", ids: [7] };

  it("refuses at once, without a card, when Odoo says no", async () => {
    fake.odoo.plan.mayChange = false;
    const { odoo_check_rights, odoo_propose_change } = tools();
    for (const refused of [
      odoo_check_rights?.execute?.(lead, options),
      odoo_check_rights?.execute?.(
        { model: "crm.lead", operation: "create" },
        options,
      ),
      odoo_propose_change?.execute?.(
        { ...lead, values: { expected_revenue: 250 } },
        options,
      ),
    ])
      await expect(refused).rejects.toBeInstanceOf(OdooAccessError);
    expect(await db.odooChange.count()).toBe(0);
  });

  it("says yes without writing, and only when somebody can confirm", async () => {
    expect(
      await tools().odoo_check_rights?.execute?.(lead, options),
    ).toMatchObject({ ok: true, allowed: true });
    expect(fake.odoo.seen.writes).toBe(0);
    expect(tools(false).odoo_check_rights).toBeUndefined();
  });
});

describe("odoo.changes", () => {
  it("changes nothing until the owner confirms, then saves once", async () => {
    const id = await propose({ expected_revenue: 250 });
    expect(await as("one").changes.get({ id })).toMatchObject({
      status: "proposed",
      rows: [{ record: "Pump deal", before: "100", after: "250" }],
    });
    expect([revenue(), fake.odoo.seen.writes]).toEqual([100, 0]);

    const answers = await Promise.allSettled([
      as("one").changes.confirm({ id }),
      as("one").changes.confirm({ id }),
      as("one").changes.confirm({ id }),
    ]);
    expect(answers.filter(({ status }) => status === "fulfilled")).toHaveLength(
      1,
    );
    expect([revenue(), fake.odoo.seen.writes]).toEqual([250, 1]);
    expect(await as("one").changes.get({ id })).toMatchObject({
      status: "done",
      result: { ids: [7], different: [], checked: true },
    });
  });

  it("is invisible to everyone else, and they can't answer it", async () => {
    const id = await propose({ expected_revenue: 250 });
    const other = as("two").changes;
    await expect(other.get({ id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(other.confirm({ id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await expect(other.cancel({ id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(fake.odoo.seen.writes).toBe(0);
  });

  it("can't be confirmed after cancelling or an hour later", async () => {
    const cancelled = await propose({ expected_revenue: 250 });
    await as("one").changes.cancel({ id: cancelled });
    const old = await propose({ expected_revenue: 250 });
    await db.odooChange.update({
      where: { id: old },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    for (const id of [cancelled, old])
      await expect(as("one").changes.confirm({ id })).rejects.toMatchObject({
        code: "CONFLICT",
      });
    expect((await as("one").changes.get({ id: old })).status).toBe("expired");
    expect(fake.odoo.seen.writes).toBe(0);
  });

  it("stops when the record changed meanwhile", async () => {
    const id = await propose({ expected_revenue: 250 });
    fake.odoo.leads.set(7, { ...fake.odoo.leads.get(7), expected_revenue: 90 });
    const after = await as("one").changes.confirm({ id });
    expect(after.status).toBe("failed");
    expect(after.error).toMatch(/changed in Odoo/);
    expect([revenue(), fake.odoo.seen.writes]).toEqual([90, 0]);
  });

  it("tells saved, refused and unsure apart, and never sends twice", async () => {
    const outcomes = [
      ["cut-after-save", false, "done"],
      ["cut-after-save", true, "unknown"],
      ["cut-before-save", false, "unknown"],
      ["refuse", false, "failed"],
      ["save", true, "done"],
    ] as const;
    for (const [onWrite, readsFail, status] of outcomes) {
      Object.assign(fake.odoo.plan, { onWrite: "save", readsFail: false });
      fake.odoo.seen.writes = 0;
      const amount = Number(revenue()) + 1;
      const id = await propose({ expected_revenue: amount });
      Object.assign(fake.odoo.plan, { onWrite, readsFail });
      const after = await as("one").changes.confirm({ id });
      expect([onWrite, readsFail, after.status]).toEqual([
        onWrite,
        readsFail,
        status,
      ]);
      expect(fake.odoo.seen.writes).toBe(1);
    }
  });

  it("shows a save the server died in as unsure, and never sends it again", async () => {
    const id = await propose({ expected_revenue: 250 });
    await db.odooChange.update({
      where: { id },
      data: { status: "sending", decidedAt: new Date(Date.now() - 600_000) },
    });
    const shown = await as("one").changes.get({ id });
    expect([shown.status, shown.error]).toEqual([
      "unknown",
      expect.stringMatching(/may or may not/),
    ]);
    await expect(as("one").changes.confirm({ id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(fake.odoo.seen.writes).toBe(0);
  });

  it("keeps the history when the database is removed, and drops what was waiting", async () => {
    const saved = await propose({ expected_revenue: 250 });
    await as("one").changes.confirm({ id: saved });
    const waiting = await propose({ expected_revenue: 300 });
    const [shop] = await as("one").connections.list();
    await as("two")
      .connections.remove({ id: shop?.id ?? "" })
      .catch(() => undefined);
    expect((await as("one").changes.get({ id: waiting })).status).toBe(
      "proposed",
    );
    await as("one").connections.remove({ id: shop?.id ?? "" });
    expect(await as("one").changes.get({ id: saved })).toMatchObject({
      status: "done",
      database: { name: "Shop", database: "shop" },
      rows: [{ after: "250" }],
    });
    expect(await as("one").changes.get({ id: waiting })).toMatchObject({
      status: "failed",
      error: expect.stringMatching(/was removed/),
    });
    await expect(
      as("one").changes.confirm({ id: waiting }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(revenue()).toBe(250);
  });

  it("gives a routine or trigger no way to propose", () => {
    expect(Object.keys(tools(false)).sort()).toEqual([
      "odoo_search",
      "odoo_total",
    ]);
  });
});
