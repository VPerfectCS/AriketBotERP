import "server-only";
import type { ToolSet } from "ai";
import type { PrismaClient } from "~/generated/prisma/client";
import { RepeatedToolCallError, ToolTimeoutError } from "~/server/agent/errors";
import { toolTimeLimitMilliseconds } from "~/server/clients/turn-limits";
import { withTimeLimit } from "~/server/_utils/with-time-limit";

type ToolExecute = NonNullable<ToolSet[string]["execute"]>;

const sameCallLimit = 2;

// A streaming tool's last value is its output.
const outputOf = async (result: ReturnType<ToolExecute>) => {
  if (
    typeof result !== "object" ||
    result === null ||
    !(Symbol.asyncIterator in result)
  )
    return result;
  const parts: object[] = [];
  for await (const part of result) parts.splice(0, 1, Object(part));
  return parts[0];
};

/**
 * Keeps one turn's tools from getting it stuck: each call has a time limit, the same call may run only twice, and
 * every call is saved before it starts, so after a crash we know what may already have happened.
 */
export const guardTools = (
  tools: ToolSet,
  turn: {
    db: PrismaClient;
    runId: string;
    safeToRepeat: ReadonlySet<string>;
    timeLimitMilliseconds?: number;
  },
): ToolSet => {
  const calls = new Map<string, number>();
  const guard =
    (name: string, execute: ToolExecute): ToolExecute =>
    async (input, options) => {
      const call = `${name} ${JSON.stringify(input)}`;
      const count = (calls.get(call) ?? 0) + 1;
      calls.set(call, count);
      if (count > sameCallLimit) throw new RepeatedToolCallError(name);
      const safeToRepeat = turn.safeToRepeat.has(name);
      const step = await turn.db.runStep.create({
        data: { runId: turn.runId, tool: name, safeToRepeat },
        select: { id: true },
      });
      const end = (failed: boolean) =>
        turn.db.runStep
          .update({
            where: { id: step.id },
            data: { finishedAt: new Date(), failed },
          })
          // The tool's own result matters more than this record of its end.
          .catch(() => undefined);
      try {
        const output = await withTimeLimit(
          outputOf(execute(input, options)),
          turn.timeLimitMilliseconds ?? toolTimeLimitMilliseconds,
          () => new ToolTimeoutError(name, safeToRepeat),
        );
        await end(false);
        return output;
      } catch (error) {
        await end(true);
        throw error;
      }
    };
  return Object.fromEntries(
    Object.entries(tools).map(([name, tool]) => [
      name,
      tool.execute === undefined
        ? tool
        : { ...tool, execute: guard(name, tool.execute) },
    ]),
  );
};
