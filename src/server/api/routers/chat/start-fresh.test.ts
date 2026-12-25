import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testDatabase = await createTestDb();
const { db } = testDatabase;

beforeEach(async () => {
  await testDatabase.reset();
  await db.user.createMany({
    data: [
      { id: "owner-1", name: "One", email: "one@example.com" },
      { id: "owner-2", name: "Two", email: "two@example.com" },
    ],
  });
  await db.bot.create({
    data: {
      id: "bot-1",
      ownerId: "owner-1",
      name: "Nova",
      nameKey: "nova",
      shape: "ghost",
      palette: "teal",
    },
  });
  await db.thread.create({ data: { id: "thread-1", botId: "bot-1" } });
});

afterAll(async () => {
  await testDatabase.close();
});

const as = (userId?: string) => createTestCaller({ db, userId }).chat;
const input = { threadId: "thread-1" };

describe("chat.startFresh", () => {
  it("begins a new session in the caller's chat", async () => {
    const { at } = await as("owner-1").startFresh(input);
    const thread = await db.thread.findUnique({ where: { id: "thread-1" } });
    expect(thread?.freshStarts).toEqual([new Date(at)]);
  });

  it("treats another owner's chat as not found", async () => {
    await expect(as("owner-2").startFresh(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("rejects an anonymous caller", async () => {
    await expect(as().startFresh(input)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});
