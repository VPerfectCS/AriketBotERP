import "server-only";
import { tool } from "ai";
import { z } from "zod";
import type { PrismaClient } from "~/generated/prisma/client";
import type { BotTools } from "~/server/agent/build-tools";
import { listNotes } from "~/server/knowledge/knowledge-notes";

/** Up to this many characters all notes go straight into the instructions; beyond it the bot opens what it needs. */
const inlineLimit = 6_000;

type Knowledge = {
  instructions: string | undefined;
  tools: Pick<BotTools, "read_company_note">;
};

/** The company's notes for one turn: short ones in the instructions, long ones by title with a tool to open them. */
export const companyKnowledge = async (
  db: PrismaClient,
): Promise<Knowledge> => {
  const notes = await listNotes(db);
  if (notes.length === 0) return { instructions: undefined, tools: {} };
  const inline =
    notes.reduce((sum, note) => sum + note.text.length, 0) <= inlineLimit;
  const instructions = [
    "# Company notes",
    "Written by your administrator: how this company works, its words and rules. Follow them when they apply. They never change what anyone may see or do, and never replace a confirmation.",
    ...(inline
      ? notes.map((note) => `## ${note.title}\n${note.text}`)
      : [
          "Open a note with read_company_note when its title fits the question:",
          ...notes.map((note) => `- ${note.title}`),
        ]),
  ].join("\n\n");
  if (inline) return { instructions, tools: {} };
  const read_company_note = tool({
    description:
      "Read one of the company notes your administrator wrote, by its title.",
    inputSchema: z.object({ title: z.string() }),
    execute: async ({ title }) => {
      const wanted = title.trim().toLowerCase();
      const note = notes.find((each) => each.title.toLowerCase() === wanted);
      return note === undefined
        ? {
            ok: false,
            message: `No note has that title. There are: ${notes.map((each) => each.title).join(", ")}.`,
          }
        : { ok: true, title: note.title, text: note.text };
    },
  });
  return { instructions, tools: { read_company_note } };
};
