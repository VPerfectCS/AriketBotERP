import "server-only";
import { OpenTelemetry } from "@ai-sdk/otel";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  BatchSpanProcessor,
  NodeTracerProvider,
} from "@opentelemetry/sdk-trace-node";
import type { TelemetryOptions } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import { log } from "~/server/clients/log";
import type { TracingConnection } from "~/server/settings/tracing-settings.schema";
import { readTracing } from "~/server/settings/tracing-settings";
import { traceTarget } from "~/server/tracing/trace-target";

/** The AI SDK's tracing options for one turn. */
export type TurnTracing = (turn: {
  runId: string;
  threadId: string;
  source: string;
}) => Pick<
  TelemetryOptions,
  "isEnabled" | "recordInputs" | "recordOutputs" | "integrations"
>;

const off: TurnTracing = () => ({ isEnabled: false });

const createProvider = (connection: TracingConnection) =>
  new NodeTracerProvider({
    resource: resourceFromAttributes({ "service.name": "ariketboterp" }),
    spanProcessors: [
      new BatchSpanProcessor(
        new OTLPTraceExporter({
          ...traceTarget(connection),
          timeoutMillis: 10_000,
        }),
        { scheduledDelayMillis: 2000 },
      ),
    ],
  });

const current: {
  settings?: string;
  provider?: ReturnType<typeof createProvider>;
} = {};

const providerFor = (connection: TracingConnection) => {
  const settings = JSON.stringify(connection);
  if (current.provider !== undefined && current.settings === settings)
    return current.provider;
  // Sends what the old one still holds; a service that is gone must not disturb the turn.
  void current.provider?.shutdown().catch(() => undefined);
  const provider = createProvider(connection);
  Object.assign(current, { settings, provider });
  return provider;
};

/** @public Sends the spans still waiting, for tests and shutdown. */
export const flushTraces = async () => {
  await current.provider?.forceFlush();
};

/**
 * Tracing as chosen in Settings. Without "include content" the questions, answers, tool inputs and Odoo data stay on
 * this server. Tracing trouble never stops a turn: it then runs untraced.
 */
export const currentTracing = async (
  db: PrismaClient,
): Promise<TurnTracing> => {
  try {
    const { connection } = await readTracing(db);
    if (connection === null) return off;
    const tracer = providerFor(connection).getTracer("ariketboterp");
    return ({ runId, threadId, source }) => ({
      isEnabled: true,
      recordInputs: connection.includeContent,
      recordOutputs: connection.includeContent,
      integrations: new OpenTelemetry({
        tracer,
        enrichSpan: () => ({
          "session.id": threadId,
          "ariket.run_id": runId,
          "ariket.source": source,
        }),
      }),
    });
  } catch (error) {
    log.warn("Tracing is off for this turn: its settings could not be used", {
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    return off;
  }
};
