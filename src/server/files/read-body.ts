import "server-only";
import type { BotstackError } from "~/server/errors";

/** A request's body, given up as soon as it passes the limit, whatever its headers claim. */
export const readBody = async (
  request: Request,
  limit: number,
  tooLarge: () => BotstackError,
): Promise<Uint8Array<ArrayBuffer>> => {
  if (Number(request.headers.get("content-length") ?? 0) > limit)
    throw tooLarge();
  const chunks: Uint8Array[] = [];
  const seen = { bytes: 0 };
  for await (const chunk of request.body ?? []) {
    seen.bytes += chunk.length;
    if (seen.bytes > limit) throw tooLarge();
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
};
