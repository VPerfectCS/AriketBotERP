import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { encodeMemoryId } from "~/server/memory/_utils/encode-memory-id";

/** The deletes for everything Better Memory keeps under one scope, for a transaction: no cascade reaches its tables. */
const deleteScope = (
  db: PrismaClient,
  scope: { folder: "users" | "groups"; key: "userId" | "groupId"; id: string },
) => {
  const folder = `${scope.folder}/${encodeMemoryId(scope.id)}/`;
  return [
    db.bettermemoryFile.deleteMany({ where: { path: { startsWith: folder } } }),
    db.bettermemoryMessage.deleteMany({
      where: { owner: `transcripts/${folder}` },
    }),
    db.bettermemoryIndexEntry.deleteMany({
      where: { keys: { path: [scope.key], equals: scope.id } },
    }),
  ];
};

/** A bot's own files, transcripts and their search entries. */
export const deleteBotMemory = (db: PrismaClient, botId: string) =>
  deleteScope(db, { folder: "users", key: "userId", id: botId });

/** What all of a person's bots know about them. */
export const deleteOwnerMemory = (db: PrismaClient, ownerId: string) =>
  deleteScope(db, { folder: "groups", key: "groupId", id: ownerId });
