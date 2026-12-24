import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testConnection = vi.hoisted(() => vi.fn());
vi.mock("~/server/ai/test-connection", () => ({ testConnection }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) => createTestCaller({ db, userId }).settings.ai;
const muse = {
  provider: "meta",
  model: "muse-ember-1.1",
  baseUrl: null,
} as const;
const own = (baseUrl: string) =>
  ({ provider: "custom", model: "qwen", baseUrl }) as const;

beforeEach(async () => {
  await testDatabase.reset();
  testConnection.mockReset().mockResolvedValue({ ok: true, milliseconds: 5 });
  await db.user.createMany({
    data: [
      { id: "boss", name: "B", email: "b@example.com", role: "admin" },
      { id: "staff", name: "S", email: "s@example.com" },
    ],
  });
});
afterAll(() => testDatabase.close());

describe("settings.ai", () => {
  it("is for administrators only", async () => {
    const save = { slot: "main", choice: muse, apiKey: "k" } as const;
    const calls = [
      () => as("staff").get(),
      () => as("staff").save(save),
      () => as("staff").test(save),
      () => as("staff").clear({ slot: "fallback" }),
    ];
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await db.appSettings.count()).toBe(0);
  });

  it("stores the key encrypted, never sends it back, and keeps it on a later save", async () => {
    await as("boss").save({ slot: "main", choice: muse, apiKey: "secret-1" });
    await as("boss").save({
      slot: "main",
      choice: { ...muse, model: "muse-spark-1.3" },
      apiKey: null,
    });
    expect(JSON.stringify(await db.appSettings.findMany())).not.toContain(
      "secret-1",
    );
    const shown = await as("boss").get();
    expect(JSON.stringify(shown)).not.toContain("secret-1");
    expect(shown.main).toMatchObject({
      hasKey: true,
      choice: { model: "muse-spark-1.3" },
    });
    await as("boss").test({ choice: muse, apiKey: null });
    expect(testConnection).toHaveBeenCalledWith({
      ...muse,
      apiKey: "secret-1",
    });
  });

  it("asks for a key when a hosted service has none", async () => {
    await expect(
      as("boss").save({ slot: "main", choice: muse, apiKey: null }),
    ).rejects.toThrow("Enter an API key for Meta Muse.");
  });

  it("never sends a saved key to another address", async () => {
    await as("boss").save({
      slot: "main",
      choice: own("https://good.example.com/v1"),
      apiKey: "secret-1",
    });
    await as("boss").test({
      choice: own("https://evil.example.com/v1"),
      apiKey: null,
    });
    expect(testConnection).toHaveBeenLastCalledWith(
      expect.objectContaining({ apiKey: null }),
    );
  });

  it("needs an address for another service, and switches the fallback off", async () => {
    await expect(
      as("boss").test({
        choice: { provider: "custom", model: "m", baseUrl: null },
        apiKey: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await as("boss").save({ slot: "fallback", choice: muse, apiKey: "k" });
    await as("boss").clear({ slot: "fallback" });
    expect((await as("boss").get()).fallback.choice).toBeNull();
  });
});
