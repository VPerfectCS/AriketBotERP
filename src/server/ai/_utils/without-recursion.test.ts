import { describe, expect, it } from "vitest";
import { z } from "zod";
import { withoutRecursion } from "./without-recursion";

describe("withoutRecursion", () => {
  it("removes every reference from a schema that contains itself", () => {
    const schema = z.toJSONSchema(
      z.object({ filter: z.json(), name: z.string() }),
    );
    expect(JSON.stringify(schema)).toContain("$ref");
    const flat = withoutRecursion(schema);
    expect(JSON.stringify(flat)).not.toMatch(/\$ref|\$defs/);
    expect(flat).toMatchObject({
      type: "object",
      properties: { name: { type: "string" } },
      required: ["filter", "name"],
    });
  });

  it("leaves a plain schema as it is", () => {
    const schema = {
      type: "object",
      properties: { a: { type: "string", description: "A" } },
    };
    expect(withoutRecursion(schema)).toEqual(schema);
  });
});
