import { describe, expect, it } from "vitest";

import { passwordFailureMessage } from "~/app/_utils/password-failure-message";

describe("passwordFailureMessage", () => {
  it.each([
    [{ code: "INVALID_PASSWORD", status: 400 }, "isn't your current password"],
    [{ status: 401 }, "You're signed out"],
    [{ status: 429 }, "Too many attempts"],
    [{ code: "SOMETHING_NEW", status: 500 }, "couldn't change your password"],
  ])("explains %o", (failure, text) => {
    expect(passwordFailureMessage(failure)).toContain(text);
  });
});
