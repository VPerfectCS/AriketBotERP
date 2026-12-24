import { beforeEach, describe, expect, it, vi } from "vitest";
import { signupAllowed } from "~/server/accounts/signup";
import { auth } from "~/server/better-auth";
import { db } from "~/server/db";
import { encodeMemoryId } from "~/server/memory/_utils/encode-memory-id";
import { createTestCaller } from "~/server/testing/test-caller";

vi.mock("~/server/db", async () => {
  const { createTestDb } = await import("~/server/testing/test-db");
  return { db: (await createTestDb()).db };
});

const as = (userId: string) => createTestCaller({ db, userId }).settings.people;
const signUp = (name: string) =>
  auth.api.signUpEmail({
    body: { name, email: `${name}@example.com`, password: "long-enough-1" },
  });
const pat = {
  name: "Pat",
  email: "Pat@Example.com",
  password: "first-pass-1",
};

beforeEach(async () => {
  await db.user.deleteMany();
});

describe("accounts", () => {
  it("makes the first account the administrator and closes signup after it", async () => {
    const { user } = await signUp("boss");
    await expect(signUp("stranger")).rejects.toMatchObject({
      body: { code: "SIGNUP_CLOSED" },
    });
    expect(await as(user.id).list()).toMatchObject([
      { email: "boss@example.com", role: "admin" },
    ]);
  });

  it("lets only the named address be first, and opens only when told to", async () => {
    const named = { open: false, adminEmail: "Boss@example.com" };
    expect(await signupAllowed(db, "thief@example.com", named)).toBe(false);
    expect(await signupAllowed(db, "boss@example.com", named)).toBe(true);
    await signUp("boss");
    const open = { open: true, adminEmail: undefined };
    expect(await signupAllowed(db, "any@example.com", open)).toBe(true);
  });

  it("adds a person who can sign in but not administer", async () => {
    const { user } = await signUp("boss");
    const { id } = await as(user.id).add(pat);
    const signedIn = await auth.api.signInEmail({
      body: { email: "pat@example.com", password: pat.password },
    });
    expect(signedIn.user.id).toBe(id);
    const calls = [
      () => as(id).list(),
      () => as(id).add(pat),
      () => as(id).remove({ id }),
    ];
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(as(user.id).add(pat)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("removes others but never the caller", async () => {
    const { user } = await signUp("boss");
    const { id } = await as(user.id).add(pat);
    await as(user.id).remove({ id });
    expect(await db.user.count()).toBe(1);
    await expect(as(user.id).remove({ id: user.id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("deletes a removed person's memory and nobody else's", async () => {
    const { user } = await signUp("boss");
    const { id } = await as(user.id).add(pat);
    const remember = async (ownerId: string) => {
      const bot = await db.bot.create({
        data: {
          ownerId,
          name: "A",
          nameKey: "a",
          palette: "teal",
          shape: "ghost",
        },
      });
      const scopes = [
        ["users", "userId", bot.id],
        ["groups", "groupId", ownerId],
      ] as const;
      for (const [folder, key, scopeId] of scopes) {
        const path = `${folder}/${encodeMemoryId(scopeId)}/`;
        await db.bettermemoryFile.create({
          data: { path: `${path}USER.md`, text: "x", etag: "1" },
        });
        await db.bettermemoryMessage.create({
          data: {
            owner: `transcripts/${path}`,
            sessionId: "s",
            id: "m",
            role: "user",
            text: "hi",
          },
        });
        await db.bettermemoryIndexEntry.create({
          data: {
            collection: "transcripts",
            id: scopeId,
            keys: { [key]: scopeId },
            trigrams: [],
            vector: [],
          },
        });
      }
    };
    await remember(id);
    await remember(user.id);
    await as(user.id).remove({ id });
    const left = await Promise.all([
      db.bettermemoryFile.count(),
      db.bettermemoryMessage.count(),
      db.bettermemoryIndexEntry.count(),
    ]);
    expect(left).toEqual([2, 2, 2]);
    expect(
      await db.bettermemoryFile.count({
        where: { path: { startsWith: `groups/${encodeMemoryId(user.id)}/` } },
      }),
    ).toBe(1);
  });
});
