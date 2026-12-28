import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { startFresh } from "~/server/channels/start-fresh";
import { loadWebChat, startWebTurn } from "~/server/channels/web-chat";
import { createWebChatTest } from "~/server/testing/web-chat-test";

const webChatTest = await createWebChatTest();
const { db, botId, ownerId, threadId, webChat } = webChatTest;
beforeEach(webChatTest.seed);
afterAll(() => webChatTest.close());

const say = async (id: string, text: string) => {
  const chat = webChat([{ text: `Reply to ${id}` }]);
  const response = await startWebTurn(
    {
      ownerId,
      botId,
      threadId,
      message: { id, role: "user", parts: [{ type: "text", text }] },
    },
    chat.deps,
  );
  await response.text();
  await chat.settled();
  return JSON.stringify(chat.model.doStreamCalls[0]?.prompt);
};
const fresh = () => startFresh(db, { ownerId, threadId, now: new Date() });

describe("start fresh", () => {
  it("the bot reads only the new session, and the page keeps everything", async () => {
    await say("u1", "Old topic");
    await fresh();
    const prompt = await say("u2", "New topic");
    expect(prompt).toContain("New topic");
    expect(prompt).not.toContain("Old topic");
    expect(prompt).not.toContain("Reply to u1");
    expect(await say("u3", "And more")).toContain("New topic");
    const page = await loadWebChat({ ownerId, botId }, { db });
    expect(page?.messages).toHaveLength(6);
    const [line] = page?.freshStarts ?? [];
    expect(line?.afterId).toBe(page?.messages[1]?.id);
  });

  it("shows one line for two starts in the same place", async () => {
    await say("u1", "Old topic");
    await fresh();
    await fresh();
    const page = await loadWebChat({ ownerId, botId }, { db });
    expect(page?.freshStarts).toHaveLength(1);
  });

  it("cancels what nobody confirmed, for this bot only, and leaves finished changes alone", async () => {
    const change = (id: string, status: "proposed" | "done", bot = botId) => ({
      id,
      ownerId: bot === botId ? ownerId : "owner-2",
      botId: bot,
      databaseName: "Bench",
      origin: "http://localhost",
      database: "bench",
      change: {},
      status,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await db.odooChange.createMany({
      data: [
        change("open", "proposed"),
        change("done", "done"),
        change("theirs", "proposed", "bot-2"),
      ],
    });
    await fresh();
    const rows = await db.odooChange.findMany({ orderBy: { id: "asc" } });
    expect(rows.map(({ id, status }) => `${id} ${status}`)).toEqual([
      "done done",
      "open cancelled",
      "theirs proposed",
    ]);
  });

  it("waits for a reply that is still coming", async () => {
    await db.run.create({ data: { botId, source: "chat", status: "running" } });
    await expect(fresh()).rejects.toMatchObject({ _tag: "BotBusyError" });
    // One that died with the server doesn't block it for good.
    const heartbeatAt = new Date(Date.now() - 3_600_000);
    await db.run.updateMany({ data: { heartbeatAt } });
    await fresh();
  });
});
