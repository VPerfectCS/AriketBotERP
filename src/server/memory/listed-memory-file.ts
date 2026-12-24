import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { NotFoundError } from "~/server/errors";
import { listBotMemoryFiles } from "~/server/memory/_utils/list-bot-memory-files";
import { MemoryFileNotFoundError } from "~/server/memory/errors";
import { memoryFilePath } from "~/server/memory/memory-file-path";

/** Where a memory file of the caller's own bot is kept. Only a path `memory.list` returns passes, which keeps the client inside the bot's two folders. */
export const listedMemoryFile = async (
  db: PrismaClient,
  ownerId: string,
  input: { botId: string; path: string },
) => {
  const bot = await db.bot.findFirst({
    where: { id: input.botId, ownerId },
    select: { id: true, ownerId: true },
  });
  if (!bot) throw new NotFoundError("bot");
  const listed = await listBotMemoryFiles(db, bot);
  const isListed = [...listed.thisBot, ...listed.aboutYou].some(
    (file) => file.path === input.path,
  );
  if (!isListed) throw new MemoryFileNotFoundError();
  const scope = input.path.startsWith("bot/") ? "bot" : "owner";
  return memoryFilePath({
    scope,
    botId: bot.id,
    ownerId: bot.ownerId,
    path: input.path.slice(scope === "bot" ? 4 : 6),
  });
};
