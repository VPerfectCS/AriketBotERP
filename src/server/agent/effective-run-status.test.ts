import { describe, expect, it } from "vitest";
import { effectiveRunStatus } from "~/server/agent/effective-run-status";

const now = new Date("2026-12-13T12:00:00Z");
const secondsAgo = (seconds: number) =>
  new Date(now.getTime() - seconds * 1000);

describe("effectiveRunStatus", () => {
  it("keeps a run with a fresh heartbeat running", () => {
    expect(
      effectiveRunStatus(
        { status: "running", heartbeatAt: secondsAgo(119) },
        now,
      ),
    ).toBe("running");
  });

  it("counts a running run whose heartbeat stopped as failed", () => {
    expect(
      effectiveRunStatus(
        { status: "running", heartbeatAt: secondsAgo(121) },
        now,
      ),
    ).toBe("failed");
  });

  it("leaves finished runs as they are", () => {
    expect(
      effectiveRunStatus(
        { status: "succeeded", heartbeatAt: secondsAgo(3600) },
        now,
      ),
    ).toBe("succeeded");
  });
});
