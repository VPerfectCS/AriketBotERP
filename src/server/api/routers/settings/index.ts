import { aiSettingsRouter } from "~/server/api/routers/settings/ai";
import { alertsRouter } from "~/server/api/routers/settings/alerts";
import { decisionRouter } from "~/server/api/routers/settings/decision";
import { knowledgeRouter } from "~/server/api/routers/settings/knowledge";
import { peopleRouter } from "~/server/api/routers/settings/people";
import { speechRouter } from "~/server/api/routers/settings/speech";
import { tracingRouter } from "~/server/api/routers/settings/tracing";
import { createTRPCRouter } from "~/server/api/trpc";

export const settingsRouter = createTRPCRouter({
  ai: aiSettingsRouter,
  alerts: alertsRouter,
  decision: decisionRouter,
  knowledge: knowledgeRouter,
  people: peopleRouter,
  speech: speechRouter,
  tracing: tracingRouter,
});
