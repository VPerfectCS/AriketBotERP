import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeOdoo, fakeOdooLogin } from "~/server/testing/fake-odoo";
import { createTestCaller } from "~/server/testing/test-caller";
import { createTestDb } from "~/server/testing/test-db";

vi.mock("~/server/clients/rate-limit", () => ({ enforceRateLimit: vi.fn() }));

const testDatabase = await createTestDb();
const { db } = testDatabase;
const as = (userId: string) =>
  createTestCaller({ db, userId }).odoo.connections;

beforeEach(async () => {
  await testDatabase.reset();
  await db.user.createMany({
    data: ["one", "two"].map((id) => ({
      id,
      name: id,
      email: `${id}@example.com`,
    })),
  });
  vi.stubGlobal("fetch", createFakeOdoo().fetch);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await testDatabase.close();
});

describe("odoo.connections", () => {
  it("keeps the key encrypted and never returns it", async () => {
    await expect(as("one").add(fakeOdooLogin)).resolves.toMatchObject({
      version: 20,
    });
    const row = await db.odooConnection.findFirstOrThrow();
    expect(row.origin).toBe("https://odoo.example.com");
    expect(JSON.stringify(row)).not.toContain("good-key");
    expect(JSON.stringify(await as("one").list())).not.toMatch(/key/i);
  });

  it("refuses a wrong key, another person's login and plain http", async () => {
    const add = (change: Partial<typeof fakeOdooLogin>) =>
      as("one").add({ ...fakeOdooLogin, ...change });
    await expect(add({ apiKey: "bad" })).rejects.toThrow(/didn't accept/);
    await expect(add({ login: "boss@example.com" })).rejects.toThrow(
      /didn't accept/,
    );
    await expect(
      add({ address: "http://odoo.example.com" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await db.odooConnection.count()).toBe(0);
  });

  it("shows and removes only the caller's own", async () => {
    const { id } = await as("one").add(fakeOdooLogin);
    expect(await as("two").list()).toEqual([]);
    await expect(as("two").remove({ id })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await as("one").remove({ id });
    expect(await as("one").list()).toEqual([]);
  });

  it("refuses the same name twice", async () => {
    await as("one").add(fakeOdooLogin);
    await expect(
      as("one").add({ ...fakeOdooLogin, name: "shop" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
