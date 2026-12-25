import "server-only";
import { withMemory } from "@bettermemory/core/ai-sdk";
import {
  convertToModelMessages,
  isStepCount,
  ToolLoopAgent,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { finishTurn } from "~/server/agent/_utils/finish-turn";
import { resolveThreadId } from "~/server/agent/_utils/resolve-thread-id";
import { runFieldsOf } from "~/server/agent/_utils/run-fields-of";
import { guardTools } from "~/server/agent/_utils/guard-tools";
import { saysNothing } from "~/server/agent/_utils/says-nothing";
import { startRunHeartbeat } from "~/server/agent/_utils/start-run-heartbeat";
import { closeUnsavedRun } from "~/server/agent/_utils/close-unsaved-run";
import { recordTurnFailure } from "~/server/agent/_utils/record-turn-failure";
import { updateSoulTool } from "~/server/agent/_utils/update-soul-tool";
import { userMessageOf } from "~/server/agent/_utils/user-message-of";
import { defaultAgentDeps, type AgentDeps } from "~/server/agent/agent-deps";
import { buildTools } from "~/server/agent/build-tools";
import {
  AnswerEmptyError,
  TurnStoppedError,
  TurnTooLongError,
} from "~/server/agent/errors";
import { lastWords } from "~/server/agent/_utils/last-words";
import { withFileContents } from "~/server/files/files-for-model";
import { modelInputOf } from "~/server/agent/model-input";
import { persistMessages } from "~/server/agent/persist-messages";
import type { RunSource } from "~/server/agent/run-source";
import { systemPrompt } from "~/server/agent/system-prompt";
import { log } from "~/server/clients/log";
import {
  turnDeadlineMilliseconds,
  turnSetupLimitMilliseconds,
} from "~/server/clients/turn-limits";
import { withTimeLimit } from "~/server/_utils/with-time-limit";
import { BotBusyError, NotFoundError } from "~/server/errors";
import { memoryIds } from "~/server/identity";
import { dropMemoryCopy } from "~/server/memory/drop-memory-copy";
import { createMemoryFiles } from "~/server/memory/memory-files";
import { companyKnowledge } from "~/server/knowledge/company-knowledge";
import { odooBriefing } from "~/server/odoo/odoo-briefing";
import { odooTools } from "~/server/odoo/odoo-tools";
import { deliverOutputTool } from "~/server/routines/deliver-output-tool";
import { routineTools } from "~/server/routines/routine-tools";
import { triggerTools } from "~/server/triggers/trigger-tools";
import { memoryPreset } from "~/modules/memory-presets";

// Enough for a long question over several areas; the last one is kept for the answer.
const maxSteps = 20;

// Reading, or changing only this app's own notes: doing it again after a crash does no harm.
const safeBotTools = [
  "odoo_search",
  "odoo_total",
  "odoo_check_rights",
  "read_company_note",
  "list_routines",
  "list_triggers",
  "find_triggers",
  "update_soul",
];

/**
 * The only place an agent runs. Returns the AI SDK result plus `runId` (the reply's id), `finished`
 * and `failureMessage` (human copy or null). A turn that cannot start records a failed Run (none if the bot is
 * busy) and throws. Only the last message, the new user one, is saved; `onClaimed` runs once the lock is held.
 */
export const runBotTurn = async (
  input: {
    botId: string;
    messages: UIMessage[];
    source: RunSource;
    /** The queued job this turn belongs to. */
    jobId?: string;
    abortSignal?: AbortSignal;
    onClaimed?: () => Promise<void> | void;
    /** Runs while the lock is still held, just before it is released, whether the turn succeeded or not. */
    onReleasing?: () => Promise<void> | void;
    /** Runs once the Run exists; a failure after this is noted in the thread under the Run's id. */
    onRunStarted?: (runId: string) => void;
  },
  deps?: AgentDeps,
) => {
  const agentDeps = deps ?? (await defaultAgentDeps());
  const { db } = agentDeps;
  const bot = await db.bot.findUnique({
    where: { id: input.botId },
    include: { owner: { select: { name: true } } },
  });
  if (bot === null) throw new NotFoundError("bot");
  const runFields = {
    ...runFieldsOf(bot.id, input.source),
    jobId: input.jobId ?? null,
  };
  // Whatever hangs, the turn ends.
  const deadline = AbortSignal.timeout(turnDeadlineMilliseconds);
  const channel =
    input.source.kind === "chat" && input.source.channel !== "web"
      ? input.source.channel
      : null;

  const lock = await agentDeps
    .acquireBotLock(bot)
    .catch(async (error: unknown) => {
      // A busy bot is no new turn: the running one already has its Run.
      if (!(error instanceof BotBusyError))
        await recordTurnFailure(db, { runFields, channel, error });
      throw error;
    });
  const started: { runId?: string; threadId?: string } = {};
  const heartbeat: { stop: () => void } = { stop: () => undefined };
  const release = async () => {
    heartbeat.stop();
    await Promise.resolve()
      .then(input.onReleasing)
      .catch((error: unknown) =>
        log.warn("A turn's release hook failed", {
          botId: bot.id,
          errorName: error instanceof Error ? error.name : "NonErrorFailure",
        }),
      );
    if (started.runId !== undefined)
      await dropMemoryCopy(db, { botId: bot.id, runId: started.runId });
    await lock.release();
  };
  try {
    await input.onClaimed?.();
    // The first step is charged here, so a turn over the limit fails before it starts; later steps in prepareStep.
    await agentDeps.enforceRateLimit("model-step", bot.ownerId);
    const lastMessage = input.messages.at(-1);
    const run = await db.run.create({
      data: { ...runFields, status: "running" },
    });
    started.runId = run.id;
    heartbeat.stop = startRunHeartbeat(db, run.id);
    input.onRunStarted?.(run.id);
    const threadId = await resolveThreadId(db, bot, input.source);
    started.threadId = threadId;
    await persistMessages(db, {
      threadId,
      channel,
      speakerBotId: bot.id,
      messages: lastMessage?.role === "user" ? [lastMessage] : [],
    });

    const routine =
      input.source.kind === "routine"
        ? await db.routine.findUnique({
            where: { id: input.source.routineId },
            select: { name: true, outputFormat: true, outputChannels: true },
          })
        : null;
    const trigger =
      input.source.kind === "trigger"
        ? await db.triggerSubscription.findUnique({
            where: { id: input.source.subscriptionId },
            select: { name: true, outputFormat: true, outputChannels: true },
          })
        : null;
    const outputSource = routine ?? trigger;
    const knowledge = await companyKnowledge(db);
    const { messages, hasFiles } = await withFileContents(db, {
      botId: bot.id,
      messages: modelInputOf(input.messages),
    });
    const memory = await withMemory(agentDeps.memory, {
      ...memoryIds(bot, run.id),
      instructions: systemPrompt({
        botName: bot.name,
        ownerName: bot.owner.name,
        source: input.source,
        routine: routine ?? undefined,
        trigger: trigger ?? undefined,
        memoryPrompt: memoryPreset.prompt,
        odoo: await odooBriefing(db, bot, {
          now: new Date(),
          ...lastWords(input.messages),
          // It reads only the words. With files it saved nothing in 80 documents, and two went wrong.
          decide:
            input.source.kind === "chat" && !hasFiles
              ? agentDeps.decide
              : undefined,
        }),
        files: hasFiles,
        knowledge: knowledge.instructions,
      }),
    });
    const deliveryFailures: string[] = [];
    const tools = buildTools({
      guard: (all) =>
        guardTools(all, {
          db,
          runId: run.id,
          safeToRepeat: new Set([
            ...safeBotTools,
            ...Object.keys(memory.tools),
          ]),
        }),
      composio: await withTimeLimit(
        agentDeps.composioTools(bot.ownerId),
        turnSetupLimitMilliseconds,
        () => new TurnTooLongError(),
      ),
      // The app's update_soul replaces OpenClaw's: it writes SOUL.md for either preset and sets the name and look too.
      memory: Object.fromEntries(
        Object.entries(memory.tools).filter(([name]) => name !== "update_soul"),
      ),
      bot: {
        update_soul: updateSoulTool({
          db,
          files: await createMemoryFiles(db),
          bot: { id: bot.id, ownerId: bot.ownerId },
        }),
        ...knowledge.tools,
        ...odooTools({
          db,
          bot,
          canPropose: input.source.kind === "chat",
          now: () => new Date(),
        }),
        ...routineTools({
          db,
          bot,
          enforceRateLimit: agentDeps.enforceRateLimit,
          now: () => new Date(),
        }),
        ...triggerTools({
          db,
          bot,
          enforceRateLimit: agentDeps.enforceRateLimit,
          now: () => new Date(),
        }),
        ...(outputSource?.outputFormat != null &&
          outputSource.outputChannels.length > 0 && {
            deliver_output: deliverOutputTool({
              db,
              bot,
              source: outputSource,
              onDeliveryFailure: (message) => deliveryFailures.push(message),
            }),
          }),
      },
    });

    const streamFailure: { message: string | null } = { message: null };
    const agent = new ToolLoopAgent({
      model: agentDeps.model,
      instructions: memory.instructions,
      tools,
      stopWhen: isStepCount(maxSteps),
      telemetry: {
        ...(agentDeps.tracing?.({
          runId: run.id,
          threadId,
          source: input.source.kind,
        }) ?? { isEnabled: false }),
        // Whole files would be far too big for a trace.
        ...(hasFiles && { recordInputs: false }),
      },
      prepareStep: async (step) => {
        if (step.stepNumber > 0)
          await agentDeps.enforceRateLimit("model-step", bot.ownerId);
        const prepared = await memory.prepareStep(step);
        // The last step may only answer, so a long search ends in words and not in silence.
        return step.stepNumber >= maxSteps - 1
          ? { ...prepared, toolChoice: "none" }
          : prepared;
      },
      onStart: memory.onStart,
      onEnd: async (event) => {
        // Saving the transcript to memory is best effort; the reply already went out.
        await withTimeLimit(
          Promise.resolve().then(() => memory.onEnd(event)),
          turnSetupLimitMilliseconds,
          () => new TurnTooLongError(),
        ).catch((error: unknown) =>
          log.warn("Memory could not save the turn", {
            runId: run.id,
            errorName: error instanceof Error ? error.name : "NonErrorFailure",
          }),
        );
      },
      // Replaces the default, which logs the raw provider error; userMessageOf logs it redacted. The SDK
      // types `error` as unknown, so it becomes human copy here, once, and nothing else holds it.
      onError: ({ error }) => {
        streamFailure.message ??= userMessageOf(error);
      },
    });
    const result = await agent.stream({
      messages: await convertToModelMessages(messages),
      abortSignal:
        input.abortSignal === undefined
          ? deadline
          : AbortSignal.any([input.abortSignal, deadline]),
    });

    const settle: { failureMessage: (message: string | null) => void } = {
      failureMessage: () => undefined,
    };
    const failureMessage = new Promise<string | null>((resolve) => {
      settle.failureMessage = resolve;
    });
    const turnFailure: { message: string | null } = { message: null };
    // Drains a copy of the stream, so the turn finishes and is saved even if the caller stops reading.
    const finished = toUIMessageStream({
      stream: result.stream,
      generateMessageId: () => run.id,
      onEnd: async ({ responseMessage, isAborted }) => {
        turnFailure.message = isAborted
          ? (deadline.aborted ? new TurnTooLongError() : new TurnStoppedError())
              .userMessage
          : (streamFailure.message ??
            (saysNothing(responseMessage)
              ? new AnswerEmptyError().userMessage
              : null));
        await finishTurn(db, {
          runId: run.id,
          threadId,
          channel,
          botId: bot.id,
          responseMessage,
          failureMessage: turnFailure.message,
          deliveryFailure:
            deliveryFailures.length > 0
              ? [...new Set(deliveryFailures)].join(" ")
              : null,
        });
        // Settled only once saved, so a failed save can still report a failure.
        settle.failureMessage(turnFailure.message);
      },
    })
      .pipeTo(new WritableStream())
      .catch(async (error: unknown) => {
        // Called first so the save error is logged even when the turn's own failure is what gets reported.
        const saveFailure = userMessageOf(error);
        const message = turnFailure.message ?? saveFailure;
        settle.failureMessage(message);
        await closeUnsavedRun(db, run.id, message);
      })
      .finally(() => {
        settle.failureMessage(null);
        return release();
      });
    return Object.assign(result, { runId: run.id, finished, failureMessage });
  } catch (error) {
    await release();
    await recordTurnFailure(db, { runFields, ...started, channel, error });
    throw error;
  }
};
