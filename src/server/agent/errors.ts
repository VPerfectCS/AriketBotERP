import "server-only";
import { BotstackError, type ErrorAction } from "~/server/errors";

export class TurnStoppedError extends BotstackError {
  readonly _tag = "TurnStoppedError";
  readonly userMessage = "This reply was stopped before it finished.";

  constructor(options: { action?: ErrorAction } = {}) {
    super("turn stopped", options);
  }
}

export class DuplicateToolError extends BotstackError {
  readonly _tag = "DuplicateToolError";
  readonly userMessage =
    "This bot has two tools with the same name, so it can't run right now.";

  constructor(
    name: string,
    firstSource: string,
    secondSource: string,
    options: { action?: ErrorAction } = {},
  ) {
    super(
      `tool "${name}" comes from both ${firstSource} and ${secondSource}`,
      options,
    );
  }
}

export class BotNameTakenError extends BotstackError {
  readonly _tag = "BotNameTakenError";
  readonly trpcCode = "CONFLICT";
  readonly userMessage: string;

  constructor(botName: string, options: { action?: ErrorAction } = {}) {
    super("bot name taken", options);
    this.userMessage = `You already have a bot called ${botName}.`;
  }
}

export class BotNameInvalidError extends BotstackError {
  readonly _tag = "BotNameInvalidError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage: string;

  constructor(reason: string, options: { action?: ErrorAction } = {}) {
    super("update_soul got a name botName refuses", options);
    this.userMessage = reason;
  }
}

export class TurnTooLongError extends BotstackError {
  readonly _tag = "TurnTooLongError";
  readonly userMessage =
    "This took too long, so I stopped. Try a smaller question, or ask again in a moment.";

  constructor() {
    super("turn passed its time limit");
  }
}

export class RepeatedToolCallError extends BotstackError {
  readonly _tag = "RepeatedToolCallError";
  readonly userMessage =
    "You already made exactly this call twice in this turn. Do not make it again: use the results you have, or tell the person what you could not find.";

  constructor(tool: string) {
    super(`tool "${tool}" was called with the same input again`);
  }
}

export class ToolTimeoutError extends BotstackError {
  readonly _tag = "ToolTimeoutError";
  readonly userMessage: string;

  constructor(tool: string, safeToRepeat: boolean) {
    super(`tool "${tool}" passed its time limit`);
    this.userMessage = safeToRepeat
      ? "This took too long and was given up. Try something smaller, or tell the person."
      : "This took too long and was given up. It may still have worked. Do not repeat it: tell the person to check.";
  }
}

export class AnswerEmptyError extends BotstackError {
  readonly _tag = "AnswerEmptyError";
  readonly userMessage =
    "The AI sent back an empty answer. Send your message again. If it keeps happening, ask an administrator to choose another AI.";

  constructor() {
    super("the model answered with nothing");
  }
}
