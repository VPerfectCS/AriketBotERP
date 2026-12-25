import "server-only";
import { APICallError } from "ai";

/** Why an AI service failed a test, in words an administrator can act on. */
export const serviceRefusal = (error: unknown) => {
  if (!APICallError.isInstance(error))
    return "The service didn't answer. Check the address and try again.";
  return refusalOfStatus(error.statusCode);
};

/** The same, from the HTTP status alone. */
export const refusalOfStatus = (status: number | undefined) => {
  if (status === 401 || status === 403)
    return "The service didn't accept this API key.";
  if (status === 404)
    return "The service doesn't know this model. Check its name.";
  if (status === 429)
    return "The service says the limit or credit of this key is used up.";
  return `The service refused the test (error ${status ?? "unknown"}). Check the model's name.`;
};
