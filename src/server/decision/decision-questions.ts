import "server-only";
import type { Experimental_DecisionQuestion } from "ai";
import { readyQuestions } from "~/server/odoo/ready-questions";
import { workAreaIds, workAreas } from "~/server/odoo/work-areas.schema";

type Choice = Extract<Experimental_DecisionQuestion, { type: "choice" }> & {
  instructions: string;
  criteria: Record<string, string>;
};

/** What the decision model is asked about one message. The answers only prepare the main AI's work: none grants a right. */
export const decisionQuestions = (
  databases: readonly string[],
): Record<string, Choice> => ({
  area: {
    type: "choice",
    instructions:
      "Which part of the business is the latest message about? It may be in any language.",
    criteria: {
      ...Object.fromEntries(workAreaIds.map((id) => [id, workAreas[id].about])),
      other:
        "None of these, several of these at once, or not about business data",
    },
  },
  action: {
    type: "choice",
    instructions: "What does the person want done?",
    criteria: {
      read: "Look something up: a list, a count, a total, a status",
      change: "Create or change a record",
      talk: "Neither: a greeting, a thank you, a question about the bot, a reminder",
    },
  },
  ready: {
    type: "choice",
    instructions:
      "Does one of these prepared lookups answer the message exactly and completely? A lookup covers the whole company with no other filter. If the message names a person, customer, product or period, or wants a list, a ranking or a split, it is none.",
    criteria: {
      ...Object.fromEntries(
        Object.entries(readyQuestions).map(([id, { about }]) => [id, about]),
      ),
      none: "No prepared lookup answers it exactly",
    },
  },
  ...(databases.length > 1 && {
    database: {
      type: "choice" as const,
      instructions: "Which linked database does the message name?",
      criteria: {
        ...Object.fromEntries(
          databases.map((name, index) => [`db${index + 1}`, name]),
        ),
        unclear: "It names none of them, or more than one",
      },
    },
  }),
});
