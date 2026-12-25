import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { effectiveRunStatus } from "~/server/agent/effective-run-status";
import { findOwnedThread } from "~/server/channels/_utils/find-owned-thread";
import { BotBusyError } from "~/server/errors";

/**
 * Starts a new session in the same chat: from now on the bot reads only newer messages. The old ones stay on the page,
 * and its memory, databases, routines and alerts stay as they are. Changes nobody confirmed yet are cancelled.
 */
export const startFresh = async (
  db: PrismaClient,
  input: { ownerId: string; threadId: string; now: Date },
) => {
  const { id, botId } = await findOwnedThread(db, input);
  const running = await db.run.findMany({
    where: { botId, status: "running" },
    select: {
      status: true,
      heartbeatAt: true,
      bot: { select: { name: true } },
    },
  });
  const alive = running.find(
    (run) => effectiveRunStatus(run, input.now) === "running",
  );
  // Its reply would land in the new session without the question it answers.
  if (alive !== undefined) throw new BotBusyError(alive.bot.name);
  await db.$transaction([
    db.thread.update({
      where: { id },
      data: { freshStarts: { push: input.now } },
    }),
    db.odooChange.updateMany({
      where: { botId, ownerId: input.ownerId, status: "proposed" },
      data: { status: "cancelled", decidedAt: input.now },
    }),
  ]);
  return { at: input.now };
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
) =>
  starts.flatMap((at) => {
    const [last] = messages
      .filter(({ createdAt }) => createdAt <= at)
      .sort(
        (one, other) => other.createdAt.getTime() - one.createdAt.getTime(),
      );
    const afterId = last?.id;
    return afterId === undefined ? [] : [{ at: at.toISOString(), afterId }];
  });
export type FreshStartLine = ReturnType<typeof freshStartLines>[number];
