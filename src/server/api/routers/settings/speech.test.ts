import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readMicrophone } from "~/server/settings/speech-settings";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testSpeech = vi.hoisted(() => vi.fn());
vi.mock("~/server/speech/test-speech", () => ({ testSpeech }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) => createTestCaller({ db, userId }).settings.speech;
const choice = { provider: "sarvam", model: "saaras:v4" } as const;

beforeEach(async () => {
  await testDatabase.reset();
  testSpeech.mockReset().mockResolvedValue({ ok: true, milliseconds: 5 });
  await db.user.createMany({
    data: [
      { id: "boss", name: "B", email: "b@example.com", role: "admin" },
      { id: "staff", name: "S", email: "s@example.com" },
    ],
  });
});
afterAll(() => testDatabase.close());

describe("settings.speech", () => {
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

  it("gives the chat a microphone only while it is on", async () => {
    expect(await readMicrophone(db)).toBeNull();
    await as("boss").save({ choice, apiKey: "secret-1" });
    expect(await readMicrophone(db)).toEqual({
      service: "Sarvam",
      maxSeconds: 29,
    });
    await as("boss").clear();
    expect(await readMicrophone(db)).toBeNull();
    expect(await db.appSettings.count()).toBe(0);
  });

  it("stores the key encrypted and never sends it back", async () => {
    await as("boss").save({ choice, apiKey: "secret-1" });
    expect(JSON.stringify(await db.appSettings.findMany())).not.toContain(
      "secret-1",
    );
    expect(await as("boss").get()).toEqual({ locked: false, choice });
  });

  it("reuses the saved key for the same service only", async () => {
    await as("boss").save({ choice, apiKey: "secret-1" });
    await as("boss").test({ choice, apiKey: null });
    expect(testSpeech).toHaveBeenLastCalledWith({
      ...choice,
      apiKey: "secret-1",
    });
    await expect(
      as("boss").test({
        choice: { provider: "openai", model: "m" },
        apiKey: null,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
