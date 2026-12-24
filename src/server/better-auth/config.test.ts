import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { auth } from "~/server/better-auth/config";

const testDatabase = await vi.hoisted(async () => {
  const { createTestDb } = await import("~/server/testing/test-db");
  return createTestDb();
});

vi.mock("~/server/db", () => ({ db: testDatabase.db }));

afterEach(async () => {
  await testDatabase.reset();
});

afterAll(async () => {
  await testDatabase.close();
});

const postAuth = (
  path: string,
  body: Record<string, string | boolean>,
  cookie = "",
) =>
  auth.handler(
    new Request(`http://localhost:3000/api/auth/${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie,
      },
      body: JSON.stringify(body),
    }),
  );

const ada = {
  name: "Ada",
  email: "ada@example.com",
  password: "a-long-enough-password",
};

describe("auth", () => {
  it("signs up with email and password and signs the new user in", async () => {
    const response = await postAuth("sign-up/email", ada);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      token: expect.any(String),
      user: { name: "Ada", email: "ada@example.com" },
    });
    expect(response.headers.get("set-cookie")).toContain("session_token");
  });

  it("signs in with the password chosen at sign-up", async () => {
    await postAuth("sign-up/email", ada);

    const response = await postAuth("sign-in/email", {
      email: ada.email,
      password: ada.password,
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      user: { email: "ada@example.com" },
    });
  });

  it("refuses a wrong password", async () => {
    await postAuth("sign-up/email", ada);

    const response = await postAuth("sign-in/email", {
      email: ada.email,
      password: "not-the-password",
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  });

  it("refuses a second account, whoever asks: signup is closed", async () => {
    await postAuth("sign-up/email", ada);

    const response = await postAuth("sign-up/email", {
      ...ada,
      email: "stranger@example.com",
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      code: "SIGNUP_CLOSED",
    });
    expect(await testDatabase.db.user.count()).toBe(1);
  });

  it("refuses a password shorter than 8 characters", async () => {
    const response = await postAuth("sign-up/email", {
      ...ada,
      password: "short",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: "PASSWORD_TOO_SHORT",
    });
  });

  describe("changing a password", () => {
    const next = "another-long-password";
    const signIn = (password: string) =>
      postAuth("sign-in/email", { email: ada.email, password });
    const cookieOf = (response: Response) =>
      response.headers.get("set-cookie")?.split(";")[0] ?? "";
    const change = (currentPassword: string, cookie: string) =>
      postAuth(
        "change-password",
        { currentPassword, newPassword: next, revokeOtherSessions: true },
        cookie,
      );

    it("replaces the old password and signs out the other devices", async () => {
      const here = cookieOf(await postAuth("sign-up/email", ada));
      await signIn(ada.password);

      const response = await change(ada.password, here);

      expect(response.status).toBe(200);
      expect((await signIn(ada.password)).status).toBe(401);
      expect(await testDatabase.db.session.count()).toBe(1);
      expect((await signIn(next)).status).toBe(200);
    });

    it("changes nothing when the current password is wrong", async () => {
      const here = cookieOf(await postAuth("sign-up/email", ada));

      const response = await change("not-the-password", here);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        code: "INVALID_PASSWORD",
      });
      expect((await signIn(ada.password)).status).toBe(200);
    });

    it("refuses somebody who isn't signed in", async () => {
      await postAuth("sign-up/email", ada);

      expect((await change(ada.password, "")).status).toBe(401);
    });
  });
});
