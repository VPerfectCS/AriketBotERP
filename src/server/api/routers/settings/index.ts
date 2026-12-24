import { aiSettingsRouter } from "~/server/api/routers/settings/ai";
import { peopleRouter } from "~/server/api/routers/settings/people";
import { tracingRouter } from "~/server/api/routers/settings/tracing";
import { createTRPCRouter } from "~/server/api/trpc";

export const settingsRouter = createTRPCRouter({
  ai: aiSettingsRouter,
  people: peopleRouter,
  tracing: tracingRouter,
});
