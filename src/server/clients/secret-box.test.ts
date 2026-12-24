import { describe, expect, it } from "vitest";
import { createSecretBox } from "./secret-box";

const box = createSecretBox("a secret of more than thirty-two characters");

describe("secret box", () => {
  it("opens what it sealed, differently each time", () => {
    const sealed = box.seal("kéy-1", "owner");
    expect(box.open(sealed, "owner")).toBe("kéy-1");
    expect(box.seal("kéy-1", "owner")).not.toBe(sealed);
  });

  it("refuses another owner, another secret, changed text and nonsense", () => {
    const sealed = box.seal("key-1", "owner");
    const other = createSecretBox("another secret of thirty-two characters!");
    const tries = [
      () => box.open(sealed, "someone else"),
      () => other.open(sealed, "owner"),
      () => box.open(`${sealed}A`, "owner"),
      () => box.open("v1.a.b.c", "owner"),
      () => box.open("", "owner"),
    ];
    for (const attempt of tries) expect(attempt).toThrow(/unreadable/);
  });
});
