import "server-only";
import type { Tool, ToolSet } from "ai";
import { catchToolErrors } from "~/server/agent/_utils/catch-tool-errors";
import { DuplicateToolError } from "~/server/agent/errors";

export type BotTools = Partial<
  Record<
    | "create_routine"
    | "update_routine"
    | "delete_routine"
    | "list_routines"
    | "deliver_output"
    | "find_triggers"
    | "subscribe_trigger"
    | "list_triggers"
    | "delete_trigger"
    | "update_soul"
    | "odoo_search"
    | "odoo_total"
    | "odoo_check_rights"
    | "odoo_propose_change"
    | "read_company_note",
    Tool
  >
>;

/** The turn's tools in order: Composio, memory, then bot tools. Two tools may not share a name. */
export const buildTools = ({
  guard = (tools) => tools,
  ...sources
}: {
  composio: ToolSet;
  memory: ToolSet;
  bot: BotTools;
  /** Wraps every tool inside the readable-error wrapper, so it still sees real failures. */
  guard?: (tools: ToolSet) => ToolSet;
}): ToolSet => {
  const sourceOf = new Map<string, string>();
  for (const [source, tools] of Object.entries(sources)) {
    for (const name of Object.keys(tools)) {
      const earlier = sourceOf.get(name);
      if (earlier !== undefined)
        throw new DuplicateToolError(name, earlier, source);
      sourceOf.set(name, source);
    }
  }
  return catchToolErrors(
    guard({ ...sources.composio, ...sources.memory, ...sources.bot }),
  );
};
