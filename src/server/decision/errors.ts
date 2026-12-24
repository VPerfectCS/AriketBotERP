import "server-only";
import { BotstackError } from "~/server/errors";

export class DecisionTooSlowError extends BotstackError {
  readonly _tag = "DecisionTooSlowError";
  readonly userMessage = "The decision model took too long to answer.";

  constructor() {
    super("decision model too slow");
    this.name = "DecisionTooSlowError";
  }
}
