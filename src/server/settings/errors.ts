import "server-only";
import { BotstackError } from "~/server/errors";

const settingsLink = {
  action: { kind: "link", label: "Open Settings", href: "/settings" },
} as const;

/** The encryption key changed since the value was saved, or the row was tampered with. */
export class SecretUnreadableError extends BotstackError {
  readonly _tag = "SecretUnreadableError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage =
    "A saved key can't be read any more. Enter it again in Settings.";

  constructor() {
    super("sealed secret unreadable", settingsLink);
  }
}

export class AiNotConfiguredError extends BotstackError {
  readonly _tag = "AiNotConfiguredError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage =
    "No AI is set up yet. An administrator can choose one in Settings.";

  constructor() {
    super("no ai provider configured", settingsLink);
  }
}

/** Saved by an environment variable, so the page may not change it. */
export class SettingLockedError extends BotstackError {
  readonly _tag = "SettingLockedError";
  readonly trpcCode = "CONFLICT";
  readonly userMessage =
    "This is set in the server's .env file, so it can't be changed here.";

  constructor() {
    super("setting is fixed by the environment");
  }
}

export class AiKeyMissingError extends BotstackError {
  readonly _tag = "AiKeyMissingError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage: string;

  constructor(provider: string) {
    super(`no key for ${provider}`);
    this.userMessage = `Enter an API key for ${provider}.`;
  }
}

export class NotAdminError extends BotstackError {
  readonly _tag = "NotAdminError";
  readonly trpcCode = "FORBIDDEN";
  readonly userMessage = "Only an administrator can do that.";

  constructor() {
    super("caller is not an admin");
  }
}

export class TracingKeyMissingError extends BotstackError {
  readonly _tag = "TracingKeyMissingError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage: string;

  constructor(service: string) {
    super(`no key for ${service}`);
    this.userMessage = `Enter the secret key for ${service}.`;
  }
}
