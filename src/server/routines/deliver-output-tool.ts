import "server-only";
import { tool } from "ai";
import { z } from "zod";
import type { PrismaClient } from "~/generated/prisma/client";
import type { ChannelId } from "~/generated/prisma/enums";
import { sendToChannels } from "~/server/channels/send-to-channels";

const deliverOutputInput = z.object({
  text: z.string().min(1).describe("The message to send to the person."),
});

type DeliverInput = {
  db: PrismaClient;
  bot: { id: string; ownerId: string; name: string; isMain: boolean };
  source: { outputChannels: ChannelId[] };
  onDeliveryFailure: (message: string) => void;
};

/**
 * Sends the run's result to each of its channels, one failing never stopping the rest. Every failure goes
 * to `onDeliveryFailure` (the Run is marked failed); the bot is told `ok: false` only when nothing was delivered.
 */
export const deliverOutputTool = ({
  db,
  bot,
  source,
  onDeliveryFailure,
}: DeliverInput) =>
  tool({
    description:
      "Send this run's result to the person on its output channels. Call it once with the final message.",
    inputSchema: deliverOutputInput,
    execute: async ({ text }) => {
      const { sentTo, failures } = await sendToChannels(db, {
        bot,
        channels: source.outputChannels,
        text,
      });
      failures.forEach(onDeliveryFailure);
      const allFailed = source.outputChannels.length > 0 && sentTo.length === 0;
      return allFailed
        ? { ok: false as const, message: failures.join(" ") }
        : { ok: true as const, sentTo };
    },
  });
