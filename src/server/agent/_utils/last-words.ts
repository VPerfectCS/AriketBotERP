import "server-only";
import type { UIMessage } from "ai";

const textOf = (message: UIMessage | undefined) =>
  message?.parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n");

/** What the person just wrote, and what they wrote before that. */
export const lastWords = (messages: UIMessage[]) => {
  const own = messages.filter(({ role }) => role === "user");
  return { message: textOf(own.at(-1)) ?? "", previous: textOf(own.at(-2)) };
};
