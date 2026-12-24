import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { companyKnowledge } from "~/server/knowledge/company-knowledge";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) =>
  createTestCaller({ db, userId }).settings.knowledge;
const note = { id: null, title: "Payment terms", text: "Always 30 days." };
const told = async () => (await companyKnowledge(db)).instructions;
const read = async (title: string) =>
  (await companyKnowledge(db)).tools.read_company_note?.execute?.(
    { title },
    { toolCallId: "t", messages: [], context: undefined },
  );

beforeEach(async () => {
  await testDatabase.reset();
  await db.user.createMany({
    data: [
      { id: "boss", name: "B", email: "b@example.com", role: "admin" },
      { id: "staff", name: "S", email: "s@example.com" },
    ],
  });
});
afterAll(() => testDatabase.close());

describe("settings.knowledge", () => {
  it("is for administrators only", async () => {
    const calls = [
      () => as("staff").list(),
      () => as("staff").save(note),
      () => as("staff").remove({ id: "x" }),
    ];
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("adds, changes and removes a note", async () => {
    const { id } = await as("boss").save(note);
    await as("boss").save({ id, title: "Payment terms", text: "45 days." });
    expect(await as("boss").list()).toEqual([
      { id, title: "Payment terms", text: "45 days." },
    ]);
    await expect(as("boss").save(note)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    await as("boss").remove({ id });
    expect(await as("boss").list()).toEqual([]);
    await expect(as("boss").save({ ...note, id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("what a bot is told", () => {
  it("is nothing without notes, and short notes in full", async () => {
    expect(await told()).toBeUndefined();
    await as("boss").save(note);
    expect(await told()).toContain("Always 30 days.");
  });

  it("is only the titles once the notes are long, and the tool opens one", async () => {
    await as("boss").save({ ...note, text: "x".repeat(7_000) });
    const text = await told();
    expect(text).toContain("- Payment terms");
    expect(text).not.toContain("xxx");
    expect(await read(" payment TERMS ")).toMatchObject({ ok: true });
    expect(await read("Holidays")).toMatchObject({
      ok: false,
      message: expect.stringContaining("Payment terms"),
    });
  });
});
