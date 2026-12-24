import { afterEach, describe, expect, it, vi } from "vitest";
import { askDecision, decideWith } from "~/server/decision/decide";

const connection = {
  provider: "custom",
  model: "small",
  baseUrl: "https://ai.example.com/v1",
  apiKey: null,
} as const;
const input = {
  message: "How many customer invoices are overdue?",
  previous: undefined,
  databases: ["Shop"],
};
const sorted = { area: "invoicing", action: "read", ready: "overdue_invoices" };
const answering = (picks: object) =>
  vi.fn(async () =>
    Response.json({
      id: "1",
      created: 1,
      model: "small",
      choices: [
        {
          index: 0,
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "c",
                type: "function",
                function: { name: "sort", arguments: JSON.stringify(picks) },
              },
            ],
          },
        },
      ],
    }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the decision model", () => {
  it("picks the area, the prepared lookup and the only database", async () => {
    vi.stubGlobal("fetch", answering(sorted));
    expect(await decideWith(connection)(input)).toEqual({
      ...sorted,
      database: "Shop",
    });
  });

  it("leaves what it isn't sure about to the main AI", async () => {
    vi.stubGlobal(
      "fetch",
      answering({
        area: "other",
        action: "talk",
        ready: "none",
        database: "unclear",
      }),
    );
    expect(
      await decideWith(connection)({ ...input, databases: ["Shop", "Farm"] }),
    ).toEqual({ area: null, action: "talk", ready: null, database: null });
  });

  it("names the database the message names", async () => {
    vi.stubGlobal("fetch", answering({ ...sorted, database: "db2" }));
    expect(
      await decideWith(connection)({ ...input, databases: ["Shop", "Farm"] }),
    ).toMatchObject({ database: "Farm" });
  });

  it("is skipped, never fatal, when it answers nonsense or fails", async () => {
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    vi.stubGlobal("fetch", answering({ area: "grant_admin" }));
    expect(await decideWith(connection)(input)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    expect(await decideWith(connection)(input)).toBeNull();
    await expect(
      askDecision(connection, input, new AbortController().signal),
    ).rejects.toThrow();
    warn.mockRestore();
  });

  it("is skipped when it is too slow", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockReturnValue(undefined);
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    const decision = decideWith(connection)(input);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await decision).toBeNull();
    warn.mockRestore();
  });
});
