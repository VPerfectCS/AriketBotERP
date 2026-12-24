import "server-only";
import { BotstackError } from "~/server/errors";

/** A request the bot may not make, whatever Odoo would say. The sentence tells the bot what to do instead. */
export class OdooRequestError extends BotstackError {
  readonly _tag = "OdooRequestError";
  readonly trpcCode = "BAD_REQUEST";
  readonly userMessage: string;

  constructor(userMessage: string) {
    super("odoo request not allowed");
    this.userMessage = userMessage;
  }
}

/** Somebody changed the record between the proposal and the confirmation. */
export class OdooRecordChangedError extends BotstackError {
  readonly _tag = "OdooRecordChangedError";
  readonly trpcCode = "CONFLICT";
  readonly userMessage =
    "This record changed in Odoo after the change was prepared. Nothing was saved. Ask again to see the current values.";

  constructor() {
    super("odoo record changed since the proposal");
  }
}
