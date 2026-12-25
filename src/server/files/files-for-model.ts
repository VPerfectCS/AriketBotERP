import "server-only";
import type { UIMessage } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import { fileIdOf, maxFiles } from "~/server/files/files.schema";

/** Files stay readable for this many of the person's messages; every one more would be paid for again. */
const messagesWithFiles = 3;

const gone = (name: string | undefined) => ({
  type: "text" as const,
  text: `[Attached earlier: "${name ?? "file"}". Its content is no longer here. If you need it, ask your owner to attach it again.]`,
});

/** The messages with the newest files filled in, and older ones named only. */
export const withFileContents = async (
  db: PrismaClient,
  input: { botId: string; messages: UIMessage[] },
): Promise<{ messages: UIMessage[]; hasFiles: boolean }> => {
  const { messages, botId } = input;
  const wanted = messages
    .filter(({ role }) => role === "user")
    .slice(-messagesWithFiles)
    .flatMap(({ parts }) =>
      parts.flatMap((part) =>
        part.type === "file" ? [fileIdOf(part.url)] : [],
      ),
    )
    .slice(-maxFiles);
  const files =
    wanted.length === 0
      ? []
      : await db.chatFile.findMany({ where: { id: { in: wanted }, botId } });
  const filled = messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (part.type !== "file") return part;
      const file = files.find(({ id }) => id === fileIdOf(part.url));
      if (file === undefined) return gone(part.filename);
      const base64 = Buffer.from(file.bytes).toString("base64");
      return {
        type: "file" as const,
        mediaType: file.mediaType,
        filename: file.name,
        url: `data:${file.mediaType};base64,${base64}`,
      };
    }),
  }));
  return { messages: filled, hasFiles: files.length > 0 };
};
