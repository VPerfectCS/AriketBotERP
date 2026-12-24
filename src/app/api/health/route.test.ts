import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "~/app/api/health/route";
import { redis } from "~/server/clients/redis";
import { db } from "~/server/db";

vi.mock("~/server/db", () => ({ db: { $queryRaw: vi.fn() } }));
vi.mock("~/server/clients/redis", () => ({ redis: { pTTL: vi.fn() } }));
const query = vi.mocked(db.$queryRaw);
const pTTL = vi.mocked(redis.pTTL);
beforeEach(() => {
  query.mockReset().mockResolvedValue([]);
  pTTL.mockReset().mockResolvedValue(-2);
});

it("is healthy when the database and Redis answer", async () => {
  const response = await GET();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});

it.each([
  ["the database", () => query.mockRejectedValue(new Error("secret host"))],
  ["Redis", () => pTTL.mockRejectedValue(new Error("secret host"))],
])("is not healthy without %s, and doesn't say why", async (_name, fail) => {
  fail();
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.text()).toBe('{"ok":false}');
});
