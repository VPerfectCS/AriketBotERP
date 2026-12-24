import "server-only";
import type { PrismaClient } from "~/generated/prisma/client";
import { uniqueViolation } from "~/server/bots/_utils/unique-violation";
import { ConflictError, NotFoundError } from "~/server/errors";

const maxNotes = 100;

export const listNotes = (db: PrismaClient) =>
  db.knowledgeNote.findMany({ orderBy: { title: "asc" } });

/** Adds a note, or replaces the one with this id. */
export const saveNote = async (
  db: PrismaClient,
  note: { id: string | null; title: string; text: string },
) => {
  const { id, ...data } = note;
  try {
    if (id === null) {
      if ((await db.knowledgeNote.count()) >= maxNotes)
        throw new ConflictError(`There can be up to ${maxNotes} notes.`);
      return await db.knowledgeNote.create({ data });
    }
    const { count } = await db.knowledgeNote.updateMany({
      where: { id },
      data,
    });
    if (count === 0) throw new NotFoundError("note");
    return { id };
  } catch (error) {
    if (error instanceof Error && uniqueViolation(error) !== null)
      throw new ConflictError("There's already a note with this title.");
    throw error;
  }
};

export const removeNote = async (db: PrismaClient, id: string) => {
  const { count } = await db.knowledgeNote.deleteMany({ where: { id } });
  if (count === 0) throw new NotFoundError("note");
};
