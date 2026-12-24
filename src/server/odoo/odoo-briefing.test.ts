import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Decision } from "~/server/decision/decide";
import { recordKinds } from "~/server/odoo/business-areas";
import { odooBriefing } from "~/server/odoo/odoo-briefing";
import { readyQuestions } from "~/server/odoo/ready-questions";
import { workAreaIds, workAreas } from "~/server/odoo/work-areas.schema";
import { createFakeOdoo, fakeOdooLogin } from "~/server/testing/fake-odoo";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

vi.mock("~/server/clients/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const bot = { id: "bot-1", ownerId: "one" };
const nothing: Decision = {
  area: null,
  action: null,
  ready: null,
  database: null,
};
const brief = (decision: Decision | null | undefined, ownerId = "one") => {
  const decide = vi.fn(async () => decision ?? null);
  return {
    decide,
    text: odooBriefing(
      db,
      { ...bot, ownerId },
      {
        now: new Date("2026-12-24T05:00:00Z"),
        message: "How many open leads?",
        previous: undefined,
        decide: decision === undefined ? undefined : decide,
      },
    ),
  };
};
const everyField = "Fields:";

beforeEach(async () => {
  await testDatabase.reset();
  vi.stubGlobal("fetch", createFakeOdoo().fetch);
  await db.user.createMany({
    data: ["one", "two"].map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
    })),
  });
  await createTestCaller({ db, userId: "one" }).odoo.connections.add(
    fakeOdooLogin,
  );
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await testDatabase.close();
});

describe("the Odoo part of the instructions", () => {
  it("is absent, and sends nothing out, without a linked database", async () => {
    const { decide, text } = brief(nothing, "two");
    expect(await text).toBeUndefined();
    expect(decide).not.toHaveBeenCalled();
  });

  it("is the full version when the decision model is off, failed or unsure", async () => {
    const texts = await Promise.all(
      [undefined, null, nothing].map((decision) => brief(decision).text),
    );
    expect(new Set(texts).size).toBe(1);
    expect(texts[0]?.split(everyField)).toHaveLength(recordKinds.length + 1);
  });

  it("details only the chosen area but still names every kind", async () => {
    const text = await brief({ ...nothing, area: "crm" }).text;
    expect(text?.split(everyField)).toHaveLength(3);
    for (const { model } of recordKinds) expect(text).toContain(model);
  });

  it("carries a prepared lookup only for a plain read", async () => {
    const ready = {
      area: "crm",
      ready: "open_leads",
      database: "Shop",
    } as const;
    expect(await brief({ ...ready, action: "read" }).text).toContain(
      "Already looked up",
    );
    for (const action of ["change", "talk", null])
      expect(await brief({ ...ready, action }).text).not.toContain(
        "Already looked up",
      );
  });

  it("goes on without the lookup when Odoo refuses it", async () => {
    await db.odooConnection.updateMany({ data: { uid: 5 } });
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    const text = await brief({
      area: "crm",
      action: "read",
      ready: "open_leads",
      database: "Shop",
    }).text;
    expect(text).toContain("crm.lead");
    expect(text).not.toContain("Already looked up");
  });
});

it("areas and prepared lookups use only kinds the bot may read", () => {
  const known = new Set(recordKinds.map(({ model }) => model));
  const used = [
    ...workAreaIds.flatMap((id) => workAreas[id].models),
    ...Object.values(readyQuestions).map(({ model }) => model),
  ];
  expect(used.filter((model) => !known.has(model))).toEqual([]);
  expect([...known].filter((model) => !used.includes(model))).toEqual([]);
});
