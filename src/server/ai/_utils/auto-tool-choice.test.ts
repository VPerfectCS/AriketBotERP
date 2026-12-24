import { describe, expect, it } from "vitest";
import { autoToolChoice } from "~/server/ai/_utils/auto-tool-choice";

const tools = ["search"];

describe("autoToolChoice", () => {
  it("leaves the tools out when the model may not use them", () => {
    expect(autoToolChoice({ tools, toolChoice: { type: "none" } })).toEqual({
      tools: undefined,
      toolChoice: undefined,
    });
  });

  it.each(["auto", "required", "tool"])("keeps them for %s", (type) => {
    expect(autoToolChoice({ tools, toolChoice: { type } })).toEqual({
      tools,
      toolChoice: undefined,
    });
  });
});
