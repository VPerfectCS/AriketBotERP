import { getToolOrDynamicToolName, isToolUIPart } from "ai";
import { z } from "zod";

import type { ChatMessage } from "~/app/(app)/bots/[botId]/_utils/chat-message";

const proposal = z.object({ ok: z.literal(true), changeId: z.string() });

/** The ids of the Odoo changes a reply proposed. The id only finds the stored change; the card draws the rest. */
export const proposedChanges = (parts: ChatMessage["parts"]): string[] => [
  ...new Set(
    parts.flatMap((part) => {
      if (!isToolUIPart(part) || part.state !== "output-available") return [];
      if (getToolOrDynamicToolName(part) !== "odoo_propose_change") return [];
      const parsed = proposal.safeParse(part.output);
      return parsed.success ? [parsed.data.changeId] : [];
    }),
  ),
];
