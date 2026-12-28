import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { effectiveRunStatus } from "~/server/agent/effective-run-status";
import { findOwnedThread } from "~/server/channels/_utils/find-owned-thread";
import { BotBusyError } from "~/server/errors";

// A reply still coming would land in the new session without the question it answers.
const refuseWhileReplying = async (
  db: PrismaClient,
  { botIds, now }: { botIds: string[]; now: Date },
) => {
  const running = await db.run.findMany({
    where: { botId: { in: botIds }, status: "running" },
    select: {
      status: true,
      heartbeatAt: true,
      bot: { select: { name: true } },
    },
  });
  const alive = running.find(
    (run) => effectiveRunStatus(run, now) === "running",
  );
  if (alive !== undefined) throw new BotBusyError(alive.bot.name);
};

/** New sessions for these bots of one owner; a bot nobody wrote with yet has no chat to mark. */
const startSessions = async (
  db: PrismaClient,
  input: { ownerId: string; botIds: string[]; now: Date },
) => {
  await refuseWhileReplying(db, input);
  await db.$transaction([
    db.thread.updateMany({
      where: { botId: { in: input.botIds } },
      data: { freshStarts: { push: input.now } },
    }),
    db.odooChange.updateMany({
      where: {
        botId: { in: input.botIds },
        ownerId: input.ownerId,
        status: "proposed",
      },
      data: { status: "cancelled", decidedAt: input.now },
    }),
  ]);
  return { at: input.now };
};

/**
 * Starts a new session in the same chat: from now on the bot reads only newer messages. The old ones stay on the page,
 * and its memory, databases, routines and alerts stay as they are. Changes nobody confirmed yet are cancelled.
 */
export const startFresh = async (
  db: PrismaClient,
  input: { ownerId: string; threadId: string; now: Date },
) => {
  const { botId } = await findOwnedThread(db, input);
  return startSessions(db, { ...input, botIds: [botId] });
};

/**
 * Starts new sessions before a memory file is forgotten. The recent messages still hold what the file said and replies
 * that follow it, so the bot would go on as before. What it knows about its owner is shared by all of the owner's bots.
 */
export const startFreshToForget = async (
  db: PrismaClient,
  input: { ownerId: string; botId: string; shared: boolean; now: Date },
) => {
  const bots = await db.bot.findMany({
    where: {
      ownerId: input.ownerId,
      ...(!input.shared && { id: input.botId }),
    },
    select: { id: true },
  });
  return startSessions(db, { ...input, botIds: bots.map(({ id }) => id) });
};

/** When the chat's present session began; null when it never started fresh. */
export const sessionStart = async (db: PrismaClient, threadId: string) => {
  const thread = await db.thread.findUnique({
    where: { id: threadId },
    select: { freshStarts: true },
  });
  return thread?.freshStarts.at(-1) ?? null;
};

/** Each start with the message it comes after, for the lines on the page. One before everything shown is left out. */
export const freshStartLines = (
  starts: Date[],
  messages: { id: string; createdAt: Date }[],
) => {
  const lines = starts.flatMap((at) => {
    const [last] = messages
      .filter(({ createdAt }) => createdAt <= at)
      .sort(
        (one, other) => other.createdAt.getTime() - one.createdAt.getTime(),
      );
    const afterId = last?.id;
    return afterId === undefined ? [] : [{ at: at.toISOString(), afterId }];
  });
  // Forgetting two files in a row starts two sessions in one place: one line is enough.
  return lines.filter(
    ({ afterId }, index) => lines[index + 1]?.afterId !== afterId,
  );
};
export type FreshStartLine = ReturnType<typeof freshStartLines>[number];
