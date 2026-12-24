import "server-only";
import { z } from "zod";
import {
  OdooUnknownOutcomeError,
  OdooUnreachableError,
} from "~/server/clients/odoo/errors";

export type Json =
  string | number | boolean | null | Json[] | { [key: string]: Json };
export const jsonValue: z.ZodType<Json> = z.json();

const timeoutMilliseconds = 30_000;
const readRetryDelays = [300, 1_000];
const gatewayStatuses = new Set([502, 503, 504]);
// The connection was never made, so even a write certainly did not happen.
const notSentCodes = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);

const failureCode = z.object({ cause: z.object({ code: z.string() }) });
const wasNotSent = (error: unknown) => {
  const parsed = failureCode.safeParse(error);
  return parsed.success && notSentCodes.has(parsed.data.cause.code);
};

type Post = {
  origin: string;
  path: string;
  headers?: Record<string, string>;
  body: Json;
  /** Set for anything that changes data: it is sent once and never repeated. */
  isWrite: boolean;
};

const send = async (post: Post): Promise<{ status: number; body: Json }> => {
  const host = new URL(post.origin).host;
  try {
    const response = await fetch(`${post.origin}${post.path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...post.headers },
      body: JSON.stringify(post.body),
      // A redirect could carry the key to another server.
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMilliseconds),
    });
    if (gatewayStatuses.has(response.status)) {
      throw post.isWrite
        ? new OdooUnknownOutcomeError(host)
        : new OdooUnreachableError(host);
    }
    const parsed = jsonValue.safeParse(await response.json());
    if (parsed.success) return { status: response.status, body: parsed.data };
    throw new OdooUnreachableError(host);
  } catch (error) {
    if (post.isWrite && !wasNotSent(error))
      throw new OdooUnknownOutcomeError(host);
    throw new OdooUnreachableError(host);
  }
};

/** Posts JSON to Odoo. A read is tried up to three times; a write is sent once. */
export const odooPost = async (
  post: Post,
  attempt = 0,
): Promise<{ status: number; body: Json }> => {
  try {
    return await send(post);
  } catch (error) {
    const delay = readRetryDelays[attempt];
    if (post.isWrite || delay === undefined) throw error;
    await new Promise((resolve) => setTimeout(resolve, delay));
    return odooPost(post, attempt + 1);
  }
};
