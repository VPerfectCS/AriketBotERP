import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { PrismaClient } from "~/generated/prisma/client";
import { persistMessages } from "~/server/agent/persist-messages";
import { dayIn } from "~/server/alerts/_utils/days";
import type { AlertsFiredMessage } from "~/server/alerts/alert-fired.schema";
import { savedFindings } from "~/server/alerts/alert-findings.schema";
import { alertKindIds } from "~/server/alerts/alert-kinds.schema";
import { alertText } from "~/server/alerts/alert-text";
import { checkDatabase } from "~/server/alerts/check-database";
import { findMainBot } from "~/server/bots/_utils/find-main-bot";
import { sendToChannels } from "~/server/channels/send-to-channels";
import { clientFor } from "~/server/odoo/connections";

/**
 * Checks a person's databases with their own login and, when something changed since the last message, tells them in
 * their main bot's chat and on the channels they chose. It only reads Odoo, and never proposes a change.
 */
export const runAlerts = async (
  message: AlertsFiredMessage,
  deps: { db: PrismaClient; now: Date; open?: typeof clientFor },
): Promise<"told" | "unchanged" | "skipped"> => {
  const { db, now, open = clientFor } = deps;
  const { ownerId } = message;
  const [plan, connections, main] = await Promise.all([
    db.alertPlan.findUnique({ where: { ownerId } }),
    db.odooConnection.findMany({
      where: { ownerId },
      orderBy: { createdAt: "asc" },
    }),
    findMainBot(db, ownerId),
  ]);
  if (plan === null || connections.length === 0 || main === null)
    return "skipped";
  const bot = await db.bot.findUniqueOrThrow({
    where: { id: main.id },
    include: { thread: { select: { id: true } } },
  });
  if (bot.thread === null) return "skipped";

  const kinds = alertKindIds.filter((kind) => plan.kinds.includes(kind));
  const days = {
    today: dayIn(plan.timezone, now),
    shifted: (offset: number) => dayIn(plan.timezone, now, offset),
  };
  const findings = await Promise.all(
    connections.map((connection) =>
      checkDatabase(connection.name, () => open(connection), kinds, days),
    ),
  );
  const before = savedFindings.safeParse(plan.lastFindings).data ?? [];
  if (!message.asked && isDeepStrictEqual(findings, before)) {
    await db.alertPlan.update({ where: { ownerId }, data: { lastRunAt: now } });
    return "unchanged";
  }

  const id = `alerts-${ownerId}-${message.dueAt}`;
  // Already in the chat: an earlier try got this far, so the channels are not sent a second copy.
  if ((await db.message.findUnique({ where: { id } })) !== null)
    return "skipped";
  const text = alertText(findings, before, days.today);
  await persistMessages(db, {
    threadId: bot.thread.id,
    channel: null,
    speakerBotId: bot.id,
    messages: [{ id, role: "assistant", parts: [{ type: "text", text }] }],
  });
  await db.alertPlan.updateMany({
    where: { ownerId },
    data: { lastRunAt: now, lastFindings: findings },
  });
  await sendToChannels(db, { bot, channels: plan.channels, text });
  return "told";
};
