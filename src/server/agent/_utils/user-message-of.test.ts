import { APICallError, RetryError } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { userMessageOf } from "~/server/agent/_utils/user-message-of";
import { NotFoundError } from "~/server/errors";

const refusal = (statusCode: number, message = "no") =>
  new APICallError({
    message,
    statusCode,
    url: "https://ai.example.com",
    requestBodyValues: {},
  });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("userMessageOf", () => {
  it.each([
    [refusal(429, "Monthly spend limit reached."), /credit or spending limit/],
    [refusal(402), /credit or spending limit/],
    [refusal(429, "Slow down"), /too many questions/],
    [refusal(401), /doesn't accept its key/],
    [refusal(500, "secret detail"), /^Something on our side failed/],
    [new NotFoundError("file"), /couldn't find that file/],
  ])("%s", (error, sentence) => {
    expect(userMessageOf(error)).toMatch(sentence);
  });

  it("looks inside the error after several tries", () => {
    const error = new RetryError({
      message: "Failed after 3 attempts",
      reason: "maxRetriesExceeded",
      errors: [refusal(429, "Monthly spend limit reached.")],
    });
    expect(userMessageOf(error)).toMatch(/credit or spending limit/);
  });
});
