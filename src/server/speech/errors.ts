import "server-only";
import { BotstackError } from "~/server/errors";

export class SpeechOffError extends BotstackError {
  readonly _tag = "SpeechOffError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage =
    "Speech is switched off. An administrator can switch it on in Settings.";

  constructor() {
    super("no speech service set up");
  }
}

export class RecordingInvalidError extends BotstackError {
  readonly _tag = "RecordingInvalidError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage = "That recording can't be used. Record it again.";

  constructor() {
    super("recording is not a WAV file");
  }
}

export class RecordingTooLongError extends BotstackError {
  readonly _tag = "RecordingTooLongError";
  readonly trpcCode = "PAYLOAD_TOO_LARGE";
  readonly userMessage = "That recording is too long. Say it in shorter parts.";

  constructor() {
    super("recording over the limit");
  }
}

export class NothingHeardError extends BotstackError {
  readonly _tag = "NothingHeardError";
  readonly trpcCode = "UNPROCESSABLE_CONTENT";
  readonly userMessage =
    "I couldn't hear any words. Check your microphone and try again.";

  constructor() {
    super("empty transcript");
  }
}

/** `status` is undefined when no answer came. */
export class SpeechServiceError extends BotstackError {
  readonly _tag = "SpeechServiceError";
  readonly trpcCode = "BAD_GATEWAY";
  readonly userMessage =
    "The speech service didn't work just now. Try again, or type your message.";

  constructor(readonly status?: number) {
    super(`speech service answered ${status ?? "nothing"}`);
  }
}
