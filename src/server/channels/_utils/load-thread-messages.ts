import "server-only";
import { validateUIMessages, type UIMessage } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import {
  messageMetadataSchema,
  type MessageMetadata,
} from "~/server/agent/message-metadata.schema";
import { sessionStart } from "~/server/channels/start-fresh";
import { modelInputMessageLimit } from "~/server/agent/model-input";

/**
 * A thread's most recent messages (as many as a turn sends the model), oldest first, checked against the AI SDK's schema.
 * A turn gets the present session; the page asks for `everything`.
 */
export const loadThreadMessages = async (
  db: PrismaClient,
  threadId: string,
  { everything = false } = {},
): Promise<UIMessage<MessageMetadata>[]> => {
  const since = everything ? null : await sessionStart(db, threadId);
  const newestFirst = await db.message.findMany({
    where: { threadId, ...(since !== null && { createdAt: { gt: since } }) },
    orderBy: { createdAt: "desc" },
    take: modelInputMessageLimit,
    select: { id: true, role: true, parts: true, metadata: true },
  });
  if (newestFirst.length === 0) return [];
  return validateUIMessages<UIMessage<MessageMetadata>>({
    messages: newestFirst.reverse().map(({ metadata, ...message }) => ({
      ...message,
      metadata: metadata ?? undefined,
    })),
    metadataSchema: messageMetadataSchema.optional(),
  });
};
