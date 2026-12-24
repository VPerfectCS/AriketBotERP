import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { runBotTurn } from "~/server/agent/run-bot-turn";
import { memoryFilePath } from "~/server/memory/memory-file-path";
import { createMemoryFiles } from "~/server/memory/memory-files";
import { createAgentTest } from "~/server/testing/agent-test";

const agentTest = await createAgentTest();
const { db, botId, ownerId, chat, setup, userMessage } = agentTest;
beforeEach(agentTest.seed);
afterAll(() => agentTest.close());

const say = async (
  id: string,
  text: string,
  turns: Parameters<typeof setup>[0] = [{ text: "Fine" }],
) => {
  const { model, deps } = setup(turns);
  const turn = await runBotTurn(
    { botId, messages: [userMessage(id, text)], source: chat },
    deps,
  );
  await turn.finished;
  return model.doStreamCalls.map(({ prompt }) => JSON.stringify(prompt));
};

describe("memory in one chat that never ends", () => {
  it("knows a saved fact in the next message, and no longer after it was forgotten", async () => {
    const files = await createMemoryFiles(db);
    const paths = [
      memoryFilePath({ scope: "owner", botId, ownerId, path: "USER.md" }),
      memoryFilePath({ scope: "bot", botId, ownerId, path: "MEMORY.md" }),
    ];
    await say("m1", "Hello");
    for (const path of paths) await files.write(path, "Prefers amber tables.");
    const [after] = await say("m2", "Hello again");
    expect(after?.split("Prefers amber tables.")).toHaveLength(3);

    for (const path of paths) await files.delete(path);
    const [forgotten] = await say("m3", "And again");
    expect(forgotten).not.toContain("Prefers amber tables.");
    const copies = await db.bettermemoryFile.findMany({
      where: { text: { contains: "amber tables" } },
    });
    expect(copies).toEqual([]);
  });

  it("finds an earlier message of the same chat", async () => {
    await say("m1", "The Harbour crate is painted green.");
    const calls = await say("m2", "What did I say about it?", [
      {
        toolCall: {
          toolName: "session_search",
          input: JSON.stringify({ query: "Harbour crate" }),
        },
      },
      { text: "Green" },
    ]);
    expect(calls[1]).toContain("painted green");
  });
});
