import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { effectiveRunStatus } from "~/server/agent/effective-run-status";
import { deleteTriggers } from "~/server/bots/_utils/delete-triggers";
import { BotBusyError, NotFoundError } from "~/server/errors";
import { deleteBotMemory } from "~/server/memory/delete-memory";

/**
 * Deletes one of the owner's bots. External resources do not cascade, so its Composio triggers go
 * first (a 404 counts as gone); then its memory, its row (the rest cascades) and, if it was the main
 * bot, the promotion of the oldest remaining bot, in one transaction. Refused while it is working.
 */
export const removeBot = async (
  db: PrismaClient,
  input: { botId: string; ownerId: string; now: Date },
): Promise<{ id: string; nextBotId: string | null }> => {
  const bot = await db.bot.findFirst({
    where: { id: input.botId, ownerId: input.ownerId },
    select: {
      id: true,
      name: true,
      isMain: true,
      triggerSubscriptions: { select: { name: true, composioTriggerId: true } },
    },
  });
  if (bot === null) throw new NotFoundError("bot");
  const running = await db.run.findMany({
    where: { botId: bot.id, status: "running" },
    select: { status: true, heartbeatAt: true },
  });
  if (running.some((run) => effectiveRunStatus(run, input.now) === "running"))
    throw new BotBusyError(bot.name);

  await deleteTriggers(bot.triggerSubscriptions);

  const others = await db.bot.findMany({
    where: { ownerId: input.ownerId, id: { not: bot.id } },
    select: { id: true, isMain: true },
    orderBy: { createdAt: "asc" },
  });
  const promoted = bot.isMain ? others[0] : undefined;
  await db.$transaction([
    ...deleteBotMemory(db, bot.id),
    db.bot.delete({ where: { id: bot.id } }),
    // The main-bot index allows one main per owner, so the promotion follows the delete.
    ...(promoted === undefined
      ? []
      : [
          db.bot.update({ where: { id: promoted.id }, data: { isMain: true } }),
        ]),
  ]);
  const main = promoted ?? others.find((other) => other.isMain) ?? others[0];
  return { id: bot.id, nextBotId: main?.id ?? null };
};
