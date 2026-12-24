import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testTracing = vi.hoisted(() => vi.fn());
vi.mock("~/server/tracing/test-tracing", () => ({ testTracing }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) =>
  createTestCaller({ db, userId }).settings.tracing;
const choice = {
  service: "langfuse",
  address: "https://traces.example.com",
  account: "pk-1",
  includeContent: false,
} as const;

beforeEach(async () => {
  await testDatabase.reset();
  testTracing.mockReset().mockResolvedValue({ ok: true });
  await db.user.createMany({
    data: [
      { id: "boss", name: "B", email: "b@example.com", role: "admin" },
      { id: "staff", name: "S", email: "s@example.com" },
    ],
  });
});
afterAll(() => testDatabase.close());

describe("settings.tracing", () => {
  it("is for administrators only", async () => {
    const calls = [
      () => as("staff").get(),
      () => as("staff").save({ choice, key: "k" }),
      () => as("staff").test({ choice, key: "k" }),
      () => as("staff").clear(),
    ];
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("stores the key encrypted and never sends it back", async () => {
    await as("boss").save({ choice, key: "secret-1" });
    expect(JSON.stringify(await db.appSettings.findMany())).not.toContain(
      "secret-1",
    );
    const shown = await as("boss").get();
    expect(shown).toEqual({ locked: false, choice, hasKey: true });
  });

  it("reuses the saved key for the same address only", async () => {
    await as("boss").save({ choice, key: "secret-1" });
    await as("boss").test({ choice, key: null });
    expect(testTracing).toHaveBeenCalledWith({ ...choice, key: "secret-1" });
    await expect(
      as("boss").test({
        choice: { ...choice, address: "https://elsewhere.example.com" },
        key: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("forgets the key when switched off", async () => {
    await as("boss").save({ choice, key: "secret-1" });
    await as("boss").clear();
    expect(await db.appSettings.count()).toBe(0);
  });
});
