import { describe, expect, it, vi } from "vitest";
import { db } from "~/server/db";
import { tickDueRoutines } from "~/server/routines/routines-entry";
import { sendRoutineFired } from "~/server/routines/send-routine-fired";

const fakes = vi.hoisted(() => ({ tick: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/routines/tick-routines", () => ({
  tickRoutines: fakes.tick,
}));

describe("routines entry", () => {
  it("ticks with the database, the sender and the current time", async () => {
    fakes.tick.mockResolvedValue({ queued: 0 });
    await tickDueRoutines();
    expect(fakes.tick).toHaveBeenCalledWith({
      db,
      sendRoutineFired,
      now: expect.any(Date),
    });
  });
});
