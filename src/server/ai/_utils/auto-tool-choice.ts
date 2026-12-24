import "server-only";

/** Meta's API refuses every tool choice but "auto". "none" becomes a call without tools, and a forced call is left to the instructions. */
export const autoToolChoice = <
  Params extends { toolChoice?: { type: string } },
>(
  params: Params,
) => ({
  ...params,
  toolChoice: undefined,
  ...(params.toolChoice?.type === "none" && { tools: undefined }),
});
