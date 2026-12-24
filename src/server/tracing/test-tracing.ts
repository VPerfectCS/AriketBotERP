import "server-only";
import type { TracingConnection } from "~/server/settings/tracing-settings.schema";
import { traceTarget } from "~/server/tracing/trace-target";

const explain = (status: number) => {
  if (status === 401 || status === 403)
    return "The service refused these keys.";
  if (status === 404)
    return "There is no tracing service at this address. Check it.";
  return `The service answered with an error (${status}).`;
};

/** Sends an empty batch of traces, which shows whether the address and keys work. */
export const testTracing = async (
  connection: TracingConnection,
): Promise<{ ok: true } | { ok: false; message: string }> => {
  const { url, headers } = traceTarget(connection);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ resourceSpans: [] }),
      // The keys must not follow a redirect to another server.
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok
      ? { ok: true }
      : { ok: false, message: explain(response.status) };
  } catch {
    return {
      ok: false,
      message: "This address didn't answer. Check it and try again.",
    };
  }
};
