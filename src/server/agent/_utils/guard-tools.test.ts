import { tool } from "ai";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { guardTools } from "~/server/agent/_utils/guard-tools";
import { RepeatedToolCallError, ToolTimeoutError } from "~/server/agent/errors";
import { createAgentTest } from "~/server/testing/agent-test";

const agentTest = await createAgentTest();
const { db, botId } = agentTest;
const options = { toolCallId: "call-1", messages: [], context: {} };

beforeEach(async () => {
  await agentTest.seed();
  await db.run.create({
    data: { id: "run-1", botId, source: "chat", status: "running" },
  });
});

afterAll(async () => {
  await agentTest.close();
});

const guarded = (execute: (input: { q: string }) => Promise<string>) => {
  const { look } = guardTools(
    { look: tool({ inputSchema: z.object({ q: z.string() }), execute }) },
    {
      db,
      runId: "run-1",
      safeToRepeat: new Set(),
      timeLimitMilliseconds: 500,
    },
  );
  return async (q: string) => look?.execute?.({ q }, options);
};

describe("guardTools", () => {
  it("saves a call before it starts and again when it ends", async () => {
    const seen: number[] = [];
    const look = guarded(async () => {
      seen.push(await db.runStep.count({ where: { finishedAt: null } }));
      return "found";
    });
    expect(await look("a")).toBe("found");
    expect(seen).toEqual([1]);
    expect(await db.runStep.findFirstOrThrow()).toMatchObject({
      tool: "look",
      safeToRepeat: false,
      failed: false,
      finishedAt: expect.any(Date),
    });
  });

  it("refuses the same call a third time but allows another one", async () => {
    const work = vi.fn().mockResolvedValue("found");
    const look = guarded(work);
    await look("a");
    await look("a");
    await expect(look("a")).rejects.toBeInstanceOf(RepeatedToolCallError);
    await look("b");
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("gives up a call that hangs, and warns it may have worked", async () => {
    const look = guarded(() => new Promise<string>(() => undefined));
    const error = await look("a").catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(ToolTimeoutError);
    expect(error).toMatchObject({
      userMessage: expect.stringContaining("It may still have worked"),
    });
    expect(await db.runStep.findFirstOrThrow()).toMatchObject({ failed: true });
  });
});
