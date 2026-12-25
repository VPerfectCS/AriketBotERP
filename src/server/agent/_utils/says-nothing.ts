import "server-only";
import { isToolUIPart, type UIMessage } from "ai";

/** Some models now and then finish without a word or a tool call; the person must not be left looking at nothing. */
export const saysNothing = ({ parts }: UIMessage) =>
  !parts.some(
    (part) =>
      isToolUIPart(part) || (part.type === "text" && part.text.trim() !== ""),
  );
