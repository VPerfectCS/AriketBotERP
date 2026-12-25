import "server-only";

const isNumber = (word: string) => /^\p{N}/u.test(word);
// Accents go, but not the vowel signs of Hindi or Gujarati, which are letters there.
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();

/** The words and numbers of a name: "Part3" is "part" and "3". */
export const wordsOf = (text: string) =>
  plain(text).match(/\p{N}+|[\p{L}\p{M}]+/gu) ?? [];

export const withoutZeros = (word: string) => word.replace(/^0+(?=.)/, "");

const editDistance = (one: string, two: string) => {
  const first = Array.from({ length: two.length + 1 }, (_, index) => index);
  const last = [...one].reduce((above, letter, row) => {
    const line = [row + 1];
    for (const [column, other] of [...two].entries())
      line.push(
        Math.min(
          (above[column + 1] ?? 0) + 1,
          (line[column] ?? 0) + 1,
          (above[column] ?? 0) + (letter === other ? 0 : 1),
        ),
      );
    return line;
  }, first);
  return last.at(-1) ?? 0;
};
const alike = (one: string, two: string) =>
  1 - editDistance(one, two) / Math.max(one.length, two.length, 1);

const wordLikeness = (typed: string, word: string) => {
  if (isNumber(typed) !== isNumber(word)) return 0;
  if (!isNumber(typed))
    return typed.length > 2 && word.startsWith(typed)
      ? Math.max(0.9, alike(typed, word))
      : alike(typed, word);
  // A number is right or wrong: 12 is 012, never 13.
  if (withoutZeros(typed) === withoutZeros(word)) return 1;
  // "01" is 001, but may just as well be the start of 010 to 019.
  if (typed.startsWith("0") && word.startsWith(typed)) return 0.9;
  return word.includes(typed) ? 0.5 : 0;
};

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);

/** 0 to 1: how well a name fits what somebody typed, whatever the order, zeros, spaces or a typing mistake. */
export const nameLikeness = (typed: string, name: string) => {
  const [asked, words] = [wordsOf(typed), wordsOf(name)];
  if (asked.length === 0 || words.length === 0) return 0;
  const perWord = asked.map((word) =>
    Math.max(...words.map((other) => wordLikeness(word, other))),
  );
  const letters = (list: string[]) =>
    list.filter((word) => !isNumber(word)).join("");
  const numbersFit = asked.every(
    (word, index) => !isNumber(word) || perWord[index] === 1,
  );
  // "benchpump" is one word where the name has two.
  const joined = numbersFit ? alike(letters(asked), letters(words)) : 0;
  const extraWords = Math.max(words.length - asked.length, 0);
  return Math.max(average(perWord), joined) - Math.min(extraWords, 5) * 0.01;
};

export const isSameName = (typed: string, name: string) =>
  wordsOf(typed).map(withoutZeros).join(" ") ===
  wordsOf(name).map(withoutZeros).join(" ");
