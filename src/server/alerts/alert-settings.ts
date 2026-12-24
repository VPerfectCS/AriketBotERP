import "server-only";
import { type PrismaClient, Prisma } from "~/generated/prisma/client";
import type { ChannelId } from "~/generated/prisma/enums";
import {
  type AlertKindId,
  alertKindIds,
} from "~/server/alerts/alert-kinds.schema";
import { nextAlertRun } from "~/server/alerts/tick-alerts";
import { findMainBot } from "~/server/bots/_utils/find-main-bot";
import { ConflictError } from "~/server/errors";
import { enqueueJob } from "~/server/jobs/enqueue-job";
import { InvalidTimeZoneError } from "~/server/routines/errors";
import { isKnownTimeZone } from "~/server/routines/schedule";

type Plan = {
  kinds: AlertKindId[];
  hour: number;
  timezone: string;
  channels: ChannelId[];
};

/** A person's daily check as they set it; null when they have none. */
export const readAlertPlan = async (db: PrismaClient, ownerId: string) => {
  const plan = await db.alertPlan.findUnique({ where: { ownerId } });
  if (plan === null) return null;
  const { hour, timezone, channels, nextRunAt, lastRunAt } = plan;
  return {
    kinds: alertKindIds.filter((kind) => plan.kinds.includes(kind)),
    hour,
    timezone,
    channels,
    nextRunAt,
    lastRunAt,
  };
};

export const saveAlertPlan = async (
  db: PrismaClient,
  ownerId: string,
  plan: Plan,
  now: Date,
) => {
  if (!isKnownTimeZone(plan.timezone)) throw new InvalidTimeZoneError();
  const before = await readAlertPlan(db, ownerId);
  const sameKinds =
    before !== null &&
    alertKindIds.every(
      (kind) => before.kinds.includes(kind) === plan.kinds.includes(kind),
    );
  const data = { ...plan, nextRunAt: nextAlertRun(plan, now) };
  await db.alertPlan.upsert({
    where: { ownerId },
    create: { ownerId, ...data },
    // Another choice of checks can't be compared with the last message, so the next one starts afresh.
    update: { ...data, ...(!sameKinds && { lastFindings: Prisma.DbNull }) },
  });
};

export const removeAlertPlan = (db: PrismaClient, ownerId: string) =>
  db.alertPlan.deleteMany({ where: { ownerId } });

/** Queues a check for now. It answers in the main bot's chat even when nothing changed. */
export const askForCheck = async (
  db: PrismaClient,
  ownerId: string,
  now: Date,
) => {
  const [plan, connections, main] = await Promise.all([
    db.alertPlan.findUnique({ where: { ownerId } }),
    db.odooConnection.count({ where: { ownerId } }),
    findMainBot(db, ownerId),
  ]);
  if (plan === null) throw new ConflictError("Save your daily check first.");
  if (connections === 0) throw new ConflictError("Add an Odoo database first.");
  if (main === null)
    throw new ConflictError("Make a bot first: the check answers in its chat.");
  const dueAt = now.toISOString();
  await enqueueJob(db, {
    key: `alerts ${ownerId} ${dueAt}`,
    payload: { kind: "alerts", message: { ownerId, dueAt, asked: true } },
  });
};
