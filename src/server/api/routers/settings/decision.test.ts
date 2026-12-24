import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { currentDecide } from "~/server/decision/current-decide";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testDecision = vi.hoisted(() => vi.fn());
vi.mock("~/server/decision/test-decision", () => ({ testDecision }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) =>
  createTestCaller({ db, userId }).settings.decision;
const choice = {
  provider: "custom",
  model: "small",
  baseUrl: "https://ai.example.com/v1",
} as const;

beforeEach(async () => {
  await testDatabase.reset();
  testDecision.mockReset().mockResolvedValue({ ok: true, milliseconds: 5 });
  await db.user.createMany({
    data: [
      { id: "boss", name: "B", email: "b@example.com", role: "admin" },
      { id: "staff", name: "S", email: "s@example.com" },
    ],
  });
});
afterAll(() => testDatabase.close());

describe("settings.decision", () => {
  it("is for administrators only", async () => {
    const input = { choice, apiKey: "k" };
    const calls = [
      () => as("staff").get(),
      () => as("staff").save(input),
      () => as("staff").test(input),
      () => as("staff").clear(),
    ];
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("is off until saved, and off again when cleared", async () => {
    expect(await currentDecide(db)).toBeUndefined();
    await as("boss").save({ choice, apiKey: "secret-1" });
    expect(await currentDecide(db)).toBeTypeOf("function");
    await as("boss").clear();
    expect(await currentDecide(db)).toBeUndefined();
    expect(await db.appSettings.count()).toBe(0);
  });

  it("stores the key encrypted and never sends it back", async () => {
    await as("boss").save({ choice, apiKey: "secret-1" });
    expect(JSON.stringify(await db.appSettings.findMany())).not.toContain(
      "secret-1",
    );
    expect(await as("boss").get()).toEqual({
      locked: false,
      choice,
      hasKey: true,
    });
  });

  it("reuses the saved key for the same service and address only", async () => {
    await as("boss").save({ choice, apiKey: "secret-1" });
    await as("boss").test({ choice, apiKey: null });
    expect(testDecision).toHaveBeenLastCalledWith({
      ...choice,
      apiKey: "secret-1",
    });
    await as("boss").test({
      choice: { ...choice, baseUrl: "https://elsewhere.example.com/v1" },
      apiKey: null,
    });
    expect(testDecision).toHaveBeenLastCalledWith(
      expect.objectContaining({ apiKey: null }),
    );
    await expect(
      as("boss").test({
        choice: { provider: "openai", model: "m", baseUrl: null },
        apiKey: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
