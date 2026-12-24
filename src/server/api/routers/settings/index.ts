import { aiSettingsRouter } from "~/server/api/routers/settings/ai";
import { peopleRouter } from "~/server/api/routers/settings/people";
import { createTRPCRouter } from "~/server/api/trpc";

export const settingsRouter = createTRPCRouter({
  ai: aiSettingsRouter,
  people: peopleRouter,
});
