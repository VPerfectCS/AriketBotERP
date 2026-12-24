import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Finding } from "~/server/alerts/alert-findings.schema";
import { alertChecks } from "~/server/alerts/alert-checks";
import { runAlerts } from "~/server/alerts/run-alerts";
import { tickAlerts } from "~/server/alerts/tick-alerts";
import { createOdooClient } from "~/server/clients/odoo/odoo-client";
import {
  OdooAccessError,
  OdooUnreachableError,
} from "~/server/clients/odoo/errors";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

vi.mock("~/server/clients/rate-limit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("~/server/alerts/alert-checks", () => ({
  alertChecks: { overdue_invoices: vi.fn(), low_stock: vi.fn() },
}));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) => createTestCaller({ db, userId }).settings.alerts;
const plan = {
  kinds: ["overdue_invoices" as const, "low_stock" as const],
  hour: 8,
  timezone: "Asia/Kolkata",
  channels: [],
};
const now = new Date("2026-12-24T05:00:00Z");
const found = (count: number): Omit<Finding, "kind"> => ({
  count,
  amounts: count === 0 ? [] : ["USD 10.00"],
  examples: count === 0 ? [] : ["INV/1, Customer, due 2026-12-01"],
});
const invoices = vi.mocked(alertChecks.overdue_invoices);
const stock = vi.mocked(alertChecks.low_stock);
const opened: string[] = [];
const run = (ownerId: string, asked = false, at = now) =>
  runAlerts(
    { ownerId, dueAt: at.toISOString(), asked },
    {
      db,
      now: at,
      open: (connection) => {
        opened.push(connection.ownerId);
        return createOdooClient({
          origin: connection.origin,
          database: connection.database,
          uid: connection.uid,
          apiKey: "unused",
          version: connection.version,
        });
      },
    },
  );
const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
const messages = async (ownerId: string) =>
  (await db.message.findMany({ orderBy: { createdAt: "asc" } }))
    .filter(({ threadId }) => threadId === `thread-${ownerId}`)
    .map(({ parts }) => JSON.stringify(parts));

beforeEach(async () => {
  await testDatabase.reset();
  opened.length = 0;
  invoices.mockReset().mockResolvedValue(found(2));
  stock.mockReset().mockResolvedValue(found(0));
  for (const id of ["one", "two"]) {
    await db.user.create({
      data: { id, name: id, email: `${id}@example.com` },
    });
    await db.bot.create({
      data: {
        id: `bot-${id}`,
        ownerId: id,
        name: "A",
        nameKey: "a",
        palette: "teal",
        shape: "ghost",
        isMain: true,
      },
    });
    await db.thread.create({
      data: { id: `thread-${id}`, botId: `bot-${id}` },
    });
    await db.odooConnection.create({
      data: {
        ownerId: id,
        name: "Shop",
        origin: "https://odoo.example.com",
        database: "shop",
        login: id,
        keyCipher: "x",
        version: 20,
        uid: 5,
      },
    });
  }
});
afterAll(() => testDatabase.close());

describe("settings.alerts", () => {
  it("keeps each person's plan to themselves", async () => {
    await as("one").save(plan);
    expect(await as("one").get()).toMatchObject(plan);
    expect(await as("two").get()).toBeNull();
    await as("two").clear();
    expect(await as("one").get()).not.toBeNull();
    await as("one").clear();
    expect(await as("one").get()).toBeNull();
  });

  it("refuses an unknown time zone, no checks and a check without a plan", async () => {
    await expect(
      as("one").save({ ...plan, timezone: "Mars/Base" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(as("one").save({ ...plan, kinds: [] })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await expect(as("one").checkNow()).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("queues a check now for the caller", async () => {
    await as("one").save(plan);
    await as("one").checkNow();
    const [job] = await db.job.findMany();
    expect(job?.payload).toMatchObject({
      kind: "alerts",
      message: { ownerId: "one", asked: true },
    });
  });
});

describe("the daily check", () => {
  it("is queued once when due, then set for the next day", async () => {
    await as("one").save(plan);
    const due = new Date("2026-12-24T02:30:00Z");
    await db.alertPlan.update({
      where: { ownerId: "one" },
      data: { nextRunAt: due },
    });
    const queued = await Promise.all([
      tickAlerts(db, now),
      tickAlerts(db, now),
    ]);
    expect(queued.map((each) => each.queued)).toContain(1);
    expect(await db.job.count()).toBe(1);
    expect(await tickAlerts(db, now)).toEqual({ queued: 0 });
    // 8:00 in India.
    expect((await as("one").get())?.nextRunAt).toEqual(
      new Date("2026-12-25T02:30:00Z"),
    );
  });

  it("tells only its owner, with only their own login", async () => {
    await as("one").save(plan);
    expect(await run("one")).toBe("told");
    expect(await run("two")).toBe("skipped");
    expect(opened).toEqual(["one"]);
    const [message] = await messages("one");
    expect(message).toContain("Overdue invoices:** 2, USD 10.00 open");
    expect(await messages("two")).toEqual([]);
  });

  it("stays quiet until something changes, unless asked", async () => {
    await as("one").save(plan);
    await run("one");
    expect(await run("one", false, later(24))).toBe("unchanged");
    expect(await run("one", true, later(25))).toBe("told");
    invoices.mockResolvedValue(found(5));
    expect(await run("one", false, later(48))).toBe("told");
    const all = await messages("one");
    expect(all).toHaveLength(3);
    expect(all[2]).toContain("5 (+3 since the last message)");
  });

  it("sends nothing twice when a job is tried again", async () => {
    await as("one").save(plan);
    await run("one", true);
    expect(await run("one", true)).toBe("skipped");
    expect(await messages("one")).toHaveLength(1);
  });

  it("says what it may not read, and still does the rest", async () => {
    await as("one").save(plan);
    invoices.mockRejectedValue(new OdooAccessError("Shop"));
    stock.mockResolvedValue({ count: 1, amounts: [], examples: ["Pump"] });
    await run("one");
    const [message] = await messages("one");
    expect(message).toContain("Low stock:** 1. Pump.");
    expect(message).toContain("don't allow it: Overdue invoices.");
  });

  it("never reads as all clear when Odoo did not answer", async () => {
    await as("one").save(plan);
    invoices.mockRejectedValue(new OdooUnreachableError("Shop"));
    await run("one");
    const [message] = await messages("one");
    expect(message).toContain("could not be finished");
    expect(message).not.toContain("Nothing needs your attention");
  });

  it("does not compare with a different choice of checks", async () => {
    await as("one").save({ ...plan, kinds: ["low_stock"] });
    await run("one");
    await as("one").save(plan);
    await run("one", false, later(24));
    expect((await messages("one"))[1]).not.toContain("since the last message");
  });
});
