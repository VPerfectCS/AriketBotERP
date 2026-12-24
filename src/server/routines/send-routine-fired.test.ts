import { describe, expect, it, vi } from "vitest";
import { db } from "~/server/db";
import { sendRoutineFired } from "~/server/routines/send-routine-fired";

const fakes = vi.hoisted(() => ({ enqueue: vi.fn() }));
vi.mock("~/server/db", () => ({ db: {} }));
vi.mock("~/server/jobs/enqueue-job", () => ({ enqueueJob: fakes.enqueue }));

describe("sendRoutineFired", () => {
  it("queues one job per routine and due time", async () => {
    const message = {
      routineId: "routine-1",
      dueAt: "2027-01-01T08:00:00.000Z",
      claimedAt: "2027-01-01T08:07:00.000Z",
    };
    await sendRoutineFired(message);
    expect(fakes.enqueue).toHaveBeenCalledWith(db, {
      key: "routine:routine-1:2027-01-01T08:00:00.000Z",
      payload: { kind: "routine", message },
    });
  });
});
