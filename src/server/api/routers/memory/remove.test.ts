import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { memoryFilePath } from "~/server/memory/memory-file-path";
import { createMemoryFiles } from "~/server/memory/memory-files";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

const testDatabase = await createTestDb();
const { db } = testDatabase;

const writeFile = async (
  scope: "bot" | "owner",
  botId: string,
  path: string,
  text: string,
) => {
  const files = await createMemoryFiles(db);
  await files.write(
    memoryFilePath({ scope, botId, ownerId: "owner-1", path }),
    text,
  );
};

beforeAll(async () => {
  // prismaStorage reports once that PGlite has no BM25; keep the test output clean.
  const stdout = vi
    .spyOn(process.stdout, "write")
    .mockImplementation(() => true);
  await createMemoryFiles(db);
  stdout.mockRestore();
});

beforeEach(async () => {
  await testDatabase.reset();
  await db.user.createMany({
    data: [
      { id: "owner-1", name: "One", email: "one@example.com" },
      { id: "owner-2", name: "Two", email: "two@example.com" },
    ],
  });
  await db.bot.createMany({
    data: [
      {
        id: "bot-1",
        ownerId: "owner-1",
        name: "Nova",
        nameKey: "nova",
        palette: "teal",
        shape: "ghost",
      },
      {
        id: "bot-2",
        ownerId: "owner-1",
        name: "Pip",
        nameKey: "pip",
        palette: "brown",
        shape: "bull",
      },
    ],
  });
  await writeFile("bot", "bot-1", "SOUL.md", "I am Nova.");
  await writeFile("bot", "bot-1", "_sessions/x.json", "{}");
  await writeFile("bot", "bot-2", "SOUL.md", "I am Pip.");
  await writeFile("owner", "bot-1", "USER.md", "Likes short replies.");
});

afterAll(async () => {
  await testDatabase.close();
});

describe("memory.remove", () => {
  const as = (userId: string) => createTestCaller({ db, userId }).memory;

  it("forgets one file with its search entries, and nothing else", async () => {
    const [soul] = await db.bettermemoryFile.findMany({
      where: { text: "I am Nova." },
    });
    await db.bettermemoryIndexEntry.create({
      data: {
        collection: "files",
        id: "1",
        keys: {},
        trigrams: [],
        vector: [],
        filePath: soul?.path,
      },
    });
    await as("owner-1").remove({ botId: "bot-1", path: "bot/SOUL.md" });
    expect(await db.bettermemoryIndexEntry.count()).toBe(0);
    expect(await as("owner-1").list({ botId: "bot-1" })).toMatchObject({
      thisBot: [],
      aboutYou: [{ path: "owner/USER.md" }],
    });
    expect(await as("owner-1").list({ botId: "bot-2" })).toMatchObject({
      thisBot: [{ path: "bot/SOUL.md" }],
    });
  });

  const newSessions = async () => {
    const threads = await db.thread.findMany({ orderBy: { botId: "asc" } });
    return threads.map(({ freshStarts }) => freshStarts.length);
  };

  it("starts a new session with the bot, and with all of them for what they share", async () => {
    await db.thread.createMany({
      data: [
        { id: "thread-1", botId: "bot-1" },
        { id: "thread-2", botId: "bot-2" },
      ],
    });
    await as("owner-1").remove({ botId: "bot-1", path: "bot/SOUL.md" });
    expect(await newSessions()).toEqual([1, 0]);
    await as("owner-1").remove({ botId: "bot-1", path: "owner/USER.md" });
    expect(await newSessions()).toEqual([2, 1]);
  });

  it("forgets nothing while a reply is still coming", async () => {
    await db.run.create({
      data: { botId: "bot-1", source: "chat", status: "running" },
    });
    const files = await db.bettermemoryFile.count();
    await expect(
      as("owner-1").remove({ botId: "bot-1", path: "bot/SOUL.md" }),
    ).rejects.toThrow();
    expect(await db.bettermemoryFile.count()).toBe(files);
  });

  it("lets nobody else see or forget it", async () => {
    const input = { botId: "bot-1", path: "owner/USER.md" };
    await expect(as("owner-2").remove(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(as("owner-2").read(input)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(await as("owner-1").read(input)).toEqual({
      text: "Likes short replies.",
    });
  });

  it.each([
    "bot/../x",
    "bot/_sessions/x.json",
    "owner/../../users/bot-2/SOUL.md",
  ])("refuses the path %s", async (path) => {
    const before = await db.bettermemoryFile.count();
    await expect(
      as("owner-1").remove({ botId: "bot-1", path }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.bettermemoryFile.count()).toBe(before);
  });
});
