import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import type { ChannelId } from "~/generated/prisma/enums";
import {
  ChannelAddressMissingError,
  ChannelSendFailedError,
} from "~/server/channels/errors";
import { requireChannelModule } from "~/server/channels/require-channel-module";
import { log } from "~/server/clients/log";

/** Sends a bot's text to its owner on each channel; one failing never stops the rest. `failures` are sentences for the person. */
export const sendToChannels = async (
  db: PrismaClient,
  input: {
    bot: { id: string; ownerId: string; name: string; isMain: boolean };
    channels: readonly ChannelId[];
    text: string;
  },
) => {
  const { bot, channels } = input;
  const text = bot.isMain ? input.text : `${bot.name}: ${input.text}`;
  const sentTo: ChannelId[] = [];
  const failures: string[] = [];
  for (const channel of channels) {
    try {
      const link = await db.channelLink.findFirst({
        where: { ownerId: bot.ownerId, channel },
      });
      if (link === null) throw new ChannelSendFailedError(channel);
      await requireChannelModule(channel).send({
        link,
        text,
        botName: bot.name,
      });
      sentTo.push(channel);
    } catch (error) {
      // Only the missing-address sentence tells the person something different to do.
      const known =
        error instanceof ChannelAddressMissingError ||
        error instanceof ChannelSendFailedError
          ? error
          : new ChannelSendFailedError(channel);
      log.warn("A run could not deliver its output", {
        botId: bot.id,
        channel,
        errorName: error instanceof Error ? error.name : "NonErrorFailure",
      });
      failures.push(known.userMessage);
    }
  }
  return { sentTo, failures };
};
