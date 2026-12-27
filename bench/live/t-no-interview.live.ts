// From the team test: a tester got "What should I mainly help you with?" under every answer, for a whole day.
import { afterAll, expect, it } from "vitest";
import { version } from "./bench";
import { liveBot, mainAi } from "./live-bot";

const bot = await liveBot();
afterAll(() => bot.close(`${mainAi}-interview${process.env.RUN ?? ""}`));

const interview =
  /help you with|what should i (mainly|mostly|usually)|how should i (talk|speak|address|call)|your (name|time ?zone)\b[^.\n]*\?|मदद करूँ|મદદ કરું/i;

it(`answers on Odoo ${version} without questions about its owner or its own job`, async () => {
  const id = await bot.newBot("hr");
  const answers: string[] = [];
  for (const question of [
    "How many time off requests are waiting for approval?",
    "How many employees are in each department?",
    "इस सप्ताह कौन-कौन छुट्टी पर है ?",
    "Please always answer me in a short table.",
    "How many employees are in each department?",
  ])
    answers.push((await bot.ask(id, question)).answer);
  expect(answers.filter((answer) => answer === "")).toEqual([]);
  expect(answers.filter((answer) => interview.test(answer))).toEqual([]);
  // The preference given on the way is kept.
  expect(answers.at(-1)).toContain("|");
}, 240_000);

it("still keeps what its owner says about its job and tone", async () => {
  const id = await bot.newBot("hr");
  const first = await bot.ask(
    id,
    "You are here for leave requests and headcount. Talk to me briefly and formally. I am in Ahmedabad, India.",
  );
  const { answer } = await bot.ask(
    id,
    "Which two subjects did I say you are here for, and which city am I in?",
  );
  expect(`${first.answer} ${answer}`).not.toMatch(/your name/i);
  expect(answer).toMatch(/leave|time off/i);
  expect(answer).toMatch(/ahmedabad/i);
}, 120_000);
