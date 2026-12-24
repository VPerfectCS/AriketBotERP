import "server-only";
import { BotstackError } from "~/server/errors";

/** The request never reached Odoo or no answer came back for a read, so nothing changed. */
export class OdooUnreachableError extends BotstackError {
  readonly _tag = "OdooUnreachableError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage: string;

  constructor(host: string) {
    super(`odoo ${host} unreachable`);
    this.userMessage = `${host} isn't answering. Nothing was changed. Check the address, or try again in a minute.`;
  }
}

export class OdooSignInError extends BotstackError {
  readonly _tag = "OdooSignInError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage: string;

  constructor(host: string) {
    super(`odoo ${host} refused the key`);
    this.userMessage = `${host} didn't accept the login. The API key may be wrong, removed or expired. Add a new one in Settings.`;
  }
}

/** The person's own Odoo rights don't allow this. */
export class OdooAccessError extends BotstackError {
  readonly _tag = "OdooAccessError";
  readonly trpcCode = "FORBIDDEN";
  readonly userMessage: string;

  constructor(model: string) {
    super(`odoo access refused on ${model}`);
    this.userMessage =
      "Your Odoo rights don't allow that. Ask your Odoo administrator if you need it.";
  }
}

/** Odoo understood the request and said no; its own sentence says why. */
export class OdooRefusedError extends BotstackError {
  readonly _tag = "OdooRefusedError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage: string;

  constructor(reason: string) {
    super("odoo refused the request");
    this.userMessage = `Odoo refused: ${reason}`;
  }
}

/** A write was sent but no answer came back, so it may or may not have happened. It is never sent again blindly. */
export class OdooUnknownOutcomeError extends BotstackError {
  readonly _tag = "OdooUnknownOutcomeError";
  readonly userMessage: string;

  constructor(host: string) {
    super(`odoo ${host} did not confirm a write`);
    this.userMessage = `${host} didn't confirm the change, so it may or may not be saved. Check the record in Odoo before trying again.`;
  }
}

export class OdooVersionError extends BotstackError {
  readonly _tag = "OdooVersionError";
  readonly trpcCode = "PRECONDITION_FAILED";
  readonly userMessage: string;

  constructor(found: string) {
    super(`odoo version ${found} is not supported`);
    this.userMessage = `That server runs Odoo ${found}. Versions 17, 18, 19 and 20 are supported.`;
  }
}

export class OdooAddressError extends BotstackError {
  readonly _tag = "OdooAddressError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage =
    "Enter your Odoo's full address, for example https://company.example.com. It must start with https://.";

  constructor() {
    super("odoo address not allowed");
  }
}
