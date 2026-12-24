/** Next runs this once when the server starts, before it takes requests. */
export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("~/env");
  if (env.ARIKET_WORKER === "off") return;
  const { startBackgroundWork } = await import("~/server/jobs/jobs-entry");
  startBackgroundWork();
};
