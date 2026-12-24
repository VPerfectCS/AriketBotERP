import "server-only";
import { createModel } from "~/server/ai/create-model";
import { withTimeLimit } from "~/server/_utils/with-time-limit";
import { log } from "~/server/clients/log";
import { askChatModel } from "~/server/decision/_utils/ask-chat-model";
import { askNative, nativeModel } from "~/server/decision/_utils/ask-native";
import { decisionQuestions } from "~/server/decision/decision-questions";
import { DecisionTooSlowError } from "~/server/decision/errors";
import { workAreaIds, type WorkAreaId } from "~/server/odoo/work-areas.schema";
import type { DecisionConnection } from "~/server/settings/decision-providers.schema";

/** Past this the main AI starts without waiting any longer. */
const waitMilliseconds = 2_500;
const sureEnough = 0.8;

export type DecisionInput = {
  message: string;
  /** The person's message before this one, for "and last month?". */
  previous: string | undefined;
  databases: readonly string[];
};

/** Only what the model was sure about; null is "not sure" and leaves it to the main AI. */
export type Decision = {
  area: WorkAreaId | null;
  action: string | null;
  ready: string | null;
  database: string | null;
};
export type Decide = (input: DecisionInput) => Promise<Decision | null>;

/** Asks the decision model; throws when it fails. `decideWith` is the forgiving one. */
export const askDecision = async (
  connection: DecisionConnection,
  input: DecisionInput,
  abortSignal: AbortSignal,
): Promise<Decision> => {
  const questions = decisionQuestions(input.databases);
  const state = {
    message: input.message.slice(0, 2_000),
    ...(input.previous !== undefined && {
      previousMessage: input.previous.slice(0, 500),
    }),
  };
  const native = nativeModel(connection);
  const { provider } = connection;
  const picks =
    native !== null
      ? await askNative(native, state, questions, abortSignal)
      : await askChatModel(
          createModel({
            ...connection,
            provider: provider === "typesafe" ? "custom" : provider,
          }),
          state,
          questions,
          abortSignal,
        );
  const pick = (name: string, unsure: string) => {
    const answer = picks[name];
    return answer === undefined ||
      answer.sure < sureEnough ||
      answer.choice === unsure
      ? null
      : answer.choice;
  };
  const area = pick("area", "other");
  const database = pick("database", "unclear");
  return {
    area: workAreaIds.find((id) => id === area) ?? null,
    action: pick("action", ""),
    ready: pick("ready", "none"),
    database:
      input.databases.length === 1
        ? (input.databases[0] ?? null)
        : (input.databases[Number(database?.slice(2)) - 1] ?? null),
  };
};

/** A decision, or null when the service is slow or fails: a turn never waits for it longer than that and never breaks on it. */
export const decideWith =
  (connection: DecisionConnection): Decide =>
  async (input) => {
    const stop = new AbortController();
    try {
      return await withTimeLimit(
        askDecision(connection, input, stop.signal),
        waitMilliseconds,
        () => new DecisionTooSlowError(),
      );
    } catch (error) {
      log.warn("The decision model was skipped for this message", {
        provider: connection.provider,
        errorName: error instanceof Error ? error.name : "NonErrorFailure",
      });
      return null;
    } finally {
      stop.abort();
    }
  };
