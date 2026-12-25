import "server-only";
import { APICallError, RetryError } from "ai";
import { toTRPCError } from "~/server/errors";

const outOfCredit = /quota|spend|credit|billing|balance/i;

/** What an administrator has to do about the AI service; null for anything that isn't theirs to fix. */
const aiServiceMessage = (error: unknown) => {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(cause)) return null;
  const { statusCode: status, message, responseBody = "" } = cause;
  if (status === 401 || status === 403)
    return "The AI service doesn't accept its key any more. Ask an administrator to check it in Settings.";
  if (
    status === 402 ||
    (status === 429 && outOfCredit.test(`${message} ${responseBody}`))
  )
    return "The AI service's credit or spending limit is used up, so I can't answer. Ask an administrator to raise it, or to choose another AI in Settings.";
  if (status === 429)
    return "The AI service gets too many questions right now. Try again in a minute.";
  return null;
};

/** The human sentence for any failure: a BotstackError's own, the AI service's trouble, else a generic one (and the cause is logged). */
export const userMessageOf = (error: unknown) => {
  const { message } = toTRPCError(error);
  return aiServiceMessage(error) ?? message;
};
