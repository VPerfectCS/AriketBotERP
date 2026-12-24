import "server-only";

/** Composio keys connected accounts by the owner, so every bot of one owner shares them. */
export const composioUserId = (ownerId: string) => ownerId;

/**
 * Better Memory scopes: the bot is the user, the owner the group and the turn the session. Better Memory reads its files
 * once per session and searches only other sessions, and a chat here never ends: with the thread as the session, new
 * facts would stay unknown, forgotten ones known, and older messages impossible to find.
 */
export const memoryIds = (
  bot: { id: string; ownerId: string },
  runId: string,
) => ({ userId: bot.id, groupId: bot.ownerId, sessionId: runId });
