import { startFresh } from "~/server/api/routers/chat/start-fresh";
import { stop } from "~/server/api/routers/chat/stop";
import { createTRPCRouter } from "~/server/api/trpc";

export const chatRouter = createTRPCRouter({ startFresh, stop });
