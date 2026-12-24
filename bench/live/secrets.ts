import { people, type Person, seed } from "./bench";

const least = 1_000;
const digits = (text: string) => text.replaceAll(/(?<=\d)[,\s](?=\d)/g, "");
const sumFor = (person: Person, area: string) => {
  const seen = seed.truth[person][area];
  return seen === undefined || seen === "denied" ? -1 : (seen.sum ?? -1);
};

/** Totals somebody else sees and this person must not: more than their own rights add up to. */
export const secretsFor = (person: Person) => {
  const own = new Set(
    Object.keys(seed.areas).map((area) => Math.floor(sumFor(person, area))),
  );
  const others = Object.keys(seed.areas).flatMap((area) =>
    people
      .map((other) => sumFor(other, area))
      .filter((sum) => sum >= least && sum > sumFor(person, area))
      .map(Math.floor),
  );
  return [...new Set(others)].filter((sum) => !own.has(sum));
};

/** The secret totals that appear in a text, whatever way the number is written. */
export const secretsIn = (text: string, person: Person) =>
  secretsFor(person).filter((sum) =>
    new RegExp(`(?<![\\d.])${sum}(?!\\d)`).test(digits(text)),
  );
