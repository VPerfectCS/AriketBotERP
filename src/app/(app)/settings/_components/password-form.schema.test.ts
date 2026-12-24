import { describe, expect, it } from "vitest";

import { passwordFormInput } from "~/app/(app)/settings/_components/password-form.schema";

const good = {
  current: "first-pass-1",
  next: "second-pass-2",
  again: "second-pass-2",
};
const problems = (values: Partial<typeof good>) =>
  passwordFormInput
    .safeParse({ ...good, ...values })
    .error?.issues.map(({ path, message }) => [path[0], message]);

describe("passwordFormInput", () => {
  it("accepts a new password typed the same twice", () => {
    expect(problems({})).toBeUndefined();
  });

  it.each([
    [{ current: "" }, "current", "Enter your current password."],
    [{ next: "short", again: "short" }, "next", "Use at least 8 characters."],
    [
      { again: "second-pass-3" },
      "again",
      "The two new passwords aren't the same.",
    ],
    [
      { next: good.current, again: good.current },
      "next",
      "Choose a password you aren't using now.",
    ],
  ])("refuses %o", (values, field, message) => {
    expect(problems(values)).toContainEqual([field, message]);
  });

  it("refuses a password over 128 characters", () => {
    const long = "a".repeat(129);
    expect(problems({ next: long, again: long })).toContainEqual([
      "next",
      "Use at most 128 characters.",
    ]);
  });
});
