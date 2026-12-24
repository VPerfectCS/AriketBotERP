import "server-only";
import { z } from "zod";
import { redactSecrets } from "~/server/_utils/redact-secrets";
import {
  OdooAccessError,
  OdooRefusedError,
  OdooSignInError,
} from "~/server/clients/odoo/errors";

export const odooFault = z.object({ name: z.string(), message: z.string() });

/** The first sentences of Odoo's own message, without tracebacks or secrets. */
const reasonOf = (message: string) =>
  redactSecrets(message.split("Traceback")[0] ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300) || "no reason given.";

const personFacing =
  /(UserError|ValidationError|MissingError|RedirectWarning)$/;

/** Turns Odoo's exception name into the app's error. Anything unexpected keeps its text out of the chat. */
export const odooFailure = (
  fault: z.infer<typeof odooFault>,
  { host, model }: { host: string; model: string },
) => {
  if (/AccessDenied|SessionExpired|Unauthorized/.test(fault.name))
    return new OdooSignInError(host);
  if (/AccessError|Forbidden/.test(fault.name))
    return new OdooAccessError(model);
  if (personFacing.test(fault.name))
    return new OdooRefusedError(reasonOf(fault.message));
  return new OdooRefusedError("it could not process this request.");
};
