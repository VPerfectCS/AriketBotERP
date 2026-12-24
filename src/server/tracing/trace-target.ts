import "server-only";
import type { TracingConnection } from "~/server/settings/tracing-settings.schema";

/** The OpenTelemetry endpoint and sign-in headers of a tracing service. */
export const traceTarget = (
  connection: TracingConnection,
): { url: string; headers: Record<string, string> } => {
  const { service, account } = connection;
  const base = connection.address.replace(/\/+$/, "");
  const key = connection.key ?? "";
  if (service === "langfuse")
    return {
      url: `${base}/api/public/otel/v1/traces`,
      headers: {
        authorization: `Basic ${Buffer.from(`${account}:${key}`).toString("base64")}`,
        "x-langfuse-ingestion-version": "4",
      },
    };
  if (service === "langsmith")
    return {
      url: `${base}/otel/v1/traces`,
      headers: {
        "x-api-key": key,
        ...(account !== "" && { "Langsmith-Project": account }),
      },
    };
  return {
    url: `${base}/v1/traces`,
    headers: key === "" ? {} : { authorization: `Bearer ${key}` },
  };
};
