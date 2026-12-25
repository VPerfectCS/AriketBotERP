import { z } from "zod";
import { webChatId } from "~/server/channels/web-chat.schema";

export const startFreshInput = z.object({ threadId: webChatId });
export const startFreshOutput = z.object({ at: z.iso.datetime() });
