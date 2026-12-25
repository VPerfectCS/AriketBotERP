import { z } from "zod";
import { fileUrlPattern, maxFiles } from "~/server/files/files.schema";

/** A web chat's id, which is its Thread id; the page picks one before the first message. */
export const webChatId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** What the chat page posts: the chat id, the bot, and only the new user message (history is ours). */
export const startWebTurnRequest = z.object({
  id: webChatId,
  botId: z.string().min(1).max(64),
  message: z.object({
    id: z.string().min(1).max(64),
    role: z.literal("user"),
    parts: z
      .array(
        z.discriminatedUnion("type", [
          z.object({
            type: z.literal("text"),
            text: z.string().trim().min(1).max(20_000),
          }),
          // Only its address counts: the name and type come from the saved file.
          z.object({
            type: z.literal("file"),
            url: z.string().regex(fileUrlPattern),
            mediaType: z.string().max(100),
          }),
        ]),
      )
      .min(1)
      .max(maxFiles + 1)
      .refine(
        (parts) =>
          parts.filter(({ type }) => type === "file").length <= maxFiles,
      ),
  }),
});
