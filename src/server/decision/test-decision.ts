import "server-only";
import { serviceRefusal } from "~/server/ai/_utils/service-refusal";
import { askDecision } from "~/server/decision/decide";
import type { DecisionConnection } from "~/server/settings/decision-providers.schema";

const waitMilliseconds = 15_000;

/** Sorts one invented question, to see that the service answers and how fast. */
export const testDecision = async (connection: DecisionConnection) => {
  const startedAt = performance.now();
  try {
    const { area } = await askDecision(
      connection,
      {
        message: "How many customer invoices are overdue?",
        previous: undefined,
        databases: ["Example"],
      },
      AbortSignal.timeout(waitMilliseconds),
    );
    const milliseconds = Math.round(performance.now() - startedAt);
    return area === "invoicing"
      ? { ok: true as const, milliseconds }
      : {
          ok: false as const,
          message:
            "The model answered, but sorted a simple question wrongly. Choose another model.",
        };
  } catch (error) {
    return { ok: false as const, message: serviceRefusal(error) };
  }
};
