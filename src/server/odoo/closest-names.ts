import "server-only";
import { z } from "zod";
import { log } from "~/server/clients/log";
import type { OdooClient } from "~/server/clients/odoo/odoo-client";
import type { Json } from "~/server/clients/odoo/odoo-post";
import { type FieldInfo, readFieldInfo } from "~/server/odoo/_utils/field-info";
import {
  isSameName,
  nameLikeness,
  withoutZeros,
  wordsOf,
} from "~/server/odoo/_utils/name-likeness";
import { mayHoldNames, typedNamesIn } from "~/server/odoo/_utils/typed-names";

const readAtOnce = 200;
const maxOffered = 10;
const nearEnough = 0.6;
// Names much worse than the best one only distract.
const maxBehindBest = 0.25;
// This far ahead of the next one, and this near, the best name is the one that was meant.
const clearLead = 0.1;
const clearlyNear = 0.75;
const named = z.array(z.object({ id: z.number(), display_name: z.string() }));

const contains = (text: string): Json => ["name", "ilike", text];
const anyOf = (texts: string[]): Json[] => [
  ...texts.slice(1).map(() => "|"),
  ...texts.map(contains),
];

/** Parts of a word of which at least one survives a typing mistake: "custmer" is "cus" and "tmer". */
const piecesOf = (word: string) => {
  if (/^\p{N}/u.test(word)) return [withoutZeros(word)];
  if (word.length < 3) return [word];
  const count = word.length < 8 ? 2 : 3;
  const cut = (index: number) => Math.floor((index * word.length) / count);
  return Array.from({ length: count }, (_, index) =>
    word.slice(cut(index), cut(index + 1)),
  );
};

/** Names in Odoo closest to what somebody typed, best first, among the records this person may see. */
export const closestNames = async (
  client: OdooClient,
  model: string,
  typed: string,
) => {
  const words = wordsOf(typed).slice(0, 6);
  const none = { model, typed, isClear: false, closest: [] };
  if (words.length === 0) return none;
  const read = async (domain: Json[]) =>
    named.parse(
      await client.call({
        model,
        method: "search_read",
        args: { domain, fields: ["display_name"], limit: readAtOnce },
      }),
    );
  const rank = (rows: z.infer<typeof named>) => {
    const scored = [...new Map(rows.map((row) => [row.id, row])).values()]
      .map(({ id, display_name: name }) => ({
        id,
        name,
        score: nameLikeness(typed, name),
      }))
      .sort((one, two) => two.score - one.score);
    const least = Math.max(nearEnough, (scored[0]?.score ?? 0) - maxBehindBest);
    const [best, next] = scored;
    const same = scored.filter(({ name }) => isSameName(typed, name));
    // The same words exactly, 1" for 1'', also beats a longer name such as 1.1/2''.
    const isClear =
      (same.length === 1 && same[0] === best) ||
      (best !== undefined &&
        best.score >= clearlyNear &&
        best.score - (next?.score ?? 0) >= clearLead);
    const closest = scored
      .filter(({ score }) => score >= least)
      .slice(0, maxOffered)
      .map(({ id, name }) => ({ id, name }));
    return { model, typed, isClear, closest };
  };
  const everyWord = await Promise.all([
    read(words.map(contains)),
    read(words.flatMap((word) => anyOf(piecesOf(word)))),
  ]);
  const near = rank(everyWord.flat());
  if (near.closest.length > 0) return near;
  // A word too many, "Company" for "Co": then any one longer part will do.
  const parts = words
    .flatMap((word) => [word, ...piecesOf(word)])
    .filter((part) => part.length > 2);
  return parts.length === 0 ? none : rank(await read(anyOf(parts)));
};

const advice =
  "`closest` holds the real names nearest to what was typed, best first. isClear true: use the first one, by its id, and say its full name. isClear false: don't choose one yourself, not even the first. List the names and ask which one is meant. For a record that is still to be created, ignore this.";

/**
 * For a search by name that found nothing, or only names that contain the text: the closest real names with their
 * ids. `foundNames` are the names the search itself returned.
 */
export const checkTypedNames = async (
  client: OdooClient,
  search: {
    model: string;
    domain: Json[];
    fields?: Record<string, FieldInfo>;
    foundNames: string[];
  },
) => {
  const { model, domain, foundNames } = search;
  if (!mayHoldNames(domain)) return {};
  try {
    const fields = search.fields ?? (await readFieldInfo(client, model));
    const names = await typedNamesIn(client, { model, fields }, domain);
    const unsure = names.filter(
      ({ isOwn, typed }) =>
        !isOwn || !foundNames.some((name) => isSameName(typed, name)),
    );
    const checked = await Promise.all(
      unsure.map((name) => closestNames(client, name.model, name.typed)),
    );
    const typedNames = checked.filter(({ closest }) => closest.length > 0);
    return typedNames.length === 0 ? {} : { typedNames, advice };
  } catch (error) {
    // Only help with the names is lost; the search itself has its answer.
    log.info("Close names could not be looked up", {
      errorName: error instanceof Error ? error.name : "NonErrorFailure",
    });
    return {};
  }
};
