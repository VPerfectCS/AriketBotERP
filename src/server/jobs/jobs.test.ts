import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { claimJobs } from "~/server/jobs/claim-jobs";
import { enqueueJob } from "~/server/jobs/enqueue-job";
import type { JobPayload } from "~/server/jobs/job.schema";
import { recoverJobs } from "~/server/jobs/recover-jobs";
import { runJob } from "~/server/jobs/run-job";
import { checkUp, startWorker } from "~/server/jobs/worker";
import { RoutineRetryError } from "~/server/routines/errors";
import { createAgentTest } from "~/server/testing/agent-test";

const agentTest = await createAgentTest();
const { db, botId, threadId } = agentTest;

const now = new Date("2030-01-01T08:00:00.000Z");
const minutesLater = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000);
const payload: JobPayload = {
  kind: "routine",
  message: {
    routineId: "routine-1",
    dueAt: "2030-01-01T08:00:00.000Z",
    claimedAt: "2030-01-01T08:00:00.000Z",
  },
};

beforeEach(async () => {
  await agentTest.seed();
  await enqueueJob(db, { key: "job", payload });
});

afterAll(async () => {
  await agentTest.close();
});

const claimOne = async (at = now) => {
  const [job] = await claimJobs(db, { limit: 1, now: at });
  if (job === undefined) throw new Error("no job to claim");
  return job;
};
const onlyJob = () => db.job.findFirstOrThrow();

/** A server that took the job, started a Run and died, having called `tools`. */
const crashDuring = async (
  tools: { tool: string; safeToRepeat: boolean }[],
  at = now,
) => {
  const job = await claimOne(at);
  return db.run.create({
    data: {
      botId,
      source: "routine",
      sourceId: "routine-1",
      status: "running",
      jobId: job.id,
      startedAt: at,
      steps: { create: tools },
    },
  });
};

describe("the job queue", () => {
  it("keeps the same work once, even after it is done", async () => {
    await enqueueJob(db, { key: "job", payload });
    await runJob(db, await claimOne(), {
      handle: async () => undefined,
      now: () => now,
    });
    await enqueueJob(db, { key: "job", payload });
    expect(await db.job.count()).toBe(1);
    expect(await claimJobs(db, { limit: 5, now })).toEqual([]);
  });

  it("gives a job to one of two workers", async () => {
    const claims = await Promise.all([
      claimJobs(db, { limit: 1, now }),
      claimJobs(db, { limit: 1, now }),
    ]);
    expect(claims.flat()).toHaveLength(1);
  });

  it("waits for a busy bot without counting a failed try", async () => {
    await runJob(db, await claimOne(), {
      handle: () => Promise.reject(new RoutineRetryError()),
      now: () => now,
    });
    expect(await onlyJob()).toMatchObject({ status: "queued", attempts: 0 });
    expect(await claimJobs(db, { limit: 1, now })).toEqual([]);
    expect(
      await claimJobs(db, { limit: 1, now: minutesLater(1) }),
    ).toHaveLength(1);
  });

  it("gives up after three failed tries", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue(undefined);
    const handle = vi.fn().mockRejectedValue(new Error("db down"));
    for (const minutes of [0, 10, 20]) {
      const at = minutesLater(minutes);
      await runJob(db, await claimOne(at), { handle, now: () => at });
    }
    expect(handle).toHaveBeenCalledTimes(3);
    expect(await onlyJob()).toMatchObject({ status: "failed", attempts: 3 });
    error.mockRestore();
  });
});

describe("after a crash", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockReturnValue(undefined);
  });

  it("leaves a job alone while its worker is alive", async () => {
    await crashDuring([]);
    expect(await recoverJobs(db, minutesLater(1))).toBe(0);
    expect(await onlyJob()).toMatchObject({ status: "running" });
  });

  it("runs a job again when it had only read", async () => {
    const run = await crashDuring([
      { tool: "odoo_search", safeToRepeat: true },
    ]);
    await recoverJobs(db, minutesLater(2));
    expect(await onlyJob()).toMatchObject({ status: "queued", attempts: 1 });
    expect(
      await db.run.findUniqueOrThrow({ where: { id: run.id } }),
    ).toMatchObject({ status: "failed" });
    expect(await db.message.count()).toBe(0);
  });

  it("never repeats a job that may have changed something, and says so in the chat", async () => {
    await crashDuring([
      { tool: "odoo_search", safeToRepeat: true },
      { tool: "SEND_EMAIL", safeToRepeat: false },
    ]);
    await recoverJobs(db, minutesLater(2));
    expect(await onlyJob()).toMatchObject({ status: "failed" });
    const note = await db.message.findFirstOrThrow({ where: { threadId } });
    expect(JSON.stringify(note.parts)).toContain("SEND_EMAIL");
    expect(JSON.stringify(note.parts)).toContain("did not repeat it");
  });

  it("stops after three crashes", async () => {
    for (const minutes of [0, 10, 20]) {
      await crashDuring([], minutesLater(minutes));
      await recoverJobs(db, minutesLater(minutes + 2));
    }
    expect(await onlyJob()).toMatchObject({ status: "failed", attempts: 3 });
    expect(await db.message.count()).toBe(1);
  });

  it("marks a job done when only its own record of the end was lost", async () => {
    const run = await crashDuring([{ tool: "SEND", safeToRepeat: false }]);
    await db.run.update({
      where: { id: run.id },
      data: { status: "succeeded" },
    });
    await recoverJobs(db, minutesLater(2));
    expect(await onlyJob()).toMatchObject({ status: "done" });
  });

  it("ignores the end reported by a worker that lost its job", async () => {
    const old = await claimOne();
    await recoverJobs(db, minutesLater(2));
    await runJob(db, old, { handle: async () => undefined, now: () => now });
    expect(await onlyJob()).toMatchObject({ status: "queued" });
  });

  it("ends a chat reply that was cut off, once", async () => {
    await db.run.create({
      data: { botId, source: "chat", status: "running", heartbeatAt: now },
    });
    const deps = {
      db,
      handle: async () => undefined,
      tick: async () => ({ queued: 0 }),
      tickAlerts: async () => ({ queued: 0 }),
    };
    await checkUp({ ...deps, now: () => minutesLater(1) });
    expect(await db.message.count()).toBe(0);
    await checkUp({ ...deps, now: () => minutesLater(3) });
    await checkUp({ ...deps, now: () => minutesLater(4) });
    const [note, ...others] = await db.message.findMany();
    expect(others).toEqual([]);
    expect(JSON.stringify(note?.parts)).toContain("Nothing was changed");
  });
});

describe("the worker", () => {
  it("does queued work, and carries on when one part fails", async () => {
    const error = vi.spyOn(console, "error").mockReturnValue(undefined);
    const handle = vi.fn().mockResolvedValue(undefined);
    const worker = startWorker(
      {
        db,
        handle,
        tick: () => Promise.reject(new Error("tick failed")),
        tickAlerts: async () => ({ queued: 0 }),
        now: () => now,
      },
      { pollMilliseconds: 10, checkUpMilliseconds: 10 },
    );
    await vi.waitFor(async () => {
      expect(await onlyJob()).toMatchObject({ status: "done" });
    });
    await worker.stop();
    expect(handle).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
