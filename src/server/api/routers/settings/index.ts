import { aiSettingsRouter } from "~/server/api/routers/settings/ai";
import { alertsRouter } from "~/server/api/routers/settings/alerts";
import { decisionRouter } from "~/server/api/routers/settings/decision";
import { knowledgeRouter } from "~/server/api/routers/settings/knowledge";
import { peopleRouter } from "~/server/api/routers/settings/people";
import { tracingRouter } from "~/server/api/routers/settings/tracing";
import { createTRPCRouter } from "~/server/api/trpc";

export const settingsRouter = createTRPCRouter({
  ai: aiSettingsRouter,
  alerts: alertsRouter,
  decision: decisionRouter,
  knowledge: knowledgeRouter,
  people: peopleRouter,
  tracing: tracingRouter,
});
