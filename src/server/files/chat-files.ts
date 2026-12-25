import "server-only";
import type { UIMessage } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import { NotFoundError } from "~/server/errors";
import { cleanFileName, fileTypeOf } from "~/server/files/file-type";
import { fileIdOf, fileUrl } from "~/server/files/files.schema";

const unsentKeptMilliseconds = 24 * 60 * 60 * 1000;

/** Saves a file for one of the caller's bots, to be sent with a message. */
export const saveFile = async (
  db: PrismaClient,
  input: {
    ownerId: string;
    botId: string;
    name: string;
    bytes: Uint8Array<ArrayBuffer>;
  },
) => {
  const bot = await db.bot.findFirst({
    where: { id: input.botId, ownerId: input.ownerId },
    select: { id: true },
  });
  if (bot === null) throw new NotFoundError("bot");
  const mediaType = fileTypeOf(input.name, input.bytes);
  const { id, name } = await db.chatFile.create({
    data: {
      botId: bot.id,
      name: cleanFileName(input.name),
      mediaType,
      bytes: input.bytes,
    },
    select: { id: true, name: true },
  });
  return { url: fileUrl(id), mediaType, filename: name };
};

/** A file of one of the caller's bots; anybody else's looks the same as a missing one. */
export const readOwnFile = async (
  db: PrismaClient,
  input: { ownerId: string; id: string },
) => {
  const file = await db.chatFile.findFirst({
    where: { id: input.id, bot: { ownerId: input.ownerId } },
  });
  if (file === null) throw new NotFoundError("file");
  return file;
};

/** The message with each file's name and type as saved. A file that isn't this bot's refuses the whole message. */
export const withOwnFiles = async (
  db: PrismaClient,
  input: { botId: string; message: UIMessage },
): Promise<UIMessage> => {
  const { message, botId } = input;
  const ids = message.parts.flatMap((part) =>
    part.type === "file" ? [fileIdOf(part.url)] : [],
  );
  if (ids.length === 0) return message;
  const files = await db.chatFile.findMany({
    where: { id: { in: ids }, botId },
    select: { id: true, name: true, mediaType: true },
  });
  const parts = message.parts.map((part) => {
    if (part.type !== "file") return part;
    const file = files.find(({ id }) => id === fileIdOf(part.url));
    if (file === undefined) throw new NotFoundError("file");
    return {
      type: "file" as const,
      url: fileUrl(file.id),
      mediaType: file.mediaType,
      filename: file.name,
    };
  });
  await db.chatFile.updateMany({
    where: { id: { in: ids }, botId, sentAt: null },
    data: { sentAt: new Date() },
  });
  return { ...message, parts };
};

/** Removes files that were uploaded but never sent. */
export const forgetUnsentFiles = (db: PrismaClient, now: Date) =>
  db.chatFile.deleteMany({
    where: {
      sentAt: null,
      createdAt: { lt: new Date(now.getTime() - unsentKeptMilliseconds) },
    },
  });
