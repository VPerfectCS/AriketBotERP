// From the team test: "always answer in a short table" was removed from the memory, and the tables went on.
import { afterAll, expect, it } from "vitest";
import { createTestCaller } from "~/server/testing/test-caller";
import { version } from "./bench";
import { liveBot, mainAi } from "./live-bot";

const bot = await liveBot();
afterAll(() => bot.close(`${mainAi}-forget${process.env.RUN ?? ""}`));

it(`stops following a preference on Odoo ${version} once it is removed from the memory`, async () => {
  const id = await bot.newBot("hr");
  const question = "How many time off requests are waiting for approval?";
  await bot.ask(id, "Please always answer me in a short table.");
  const before = await bot.ask(id, question);
  await bot.ask(id, "How many employees do we have?");
  expect(before.answer).toMatch(/\|\s*:?-{2,}/);

  const { memory } = createTestCaller({ db: bot.db, userId: id });
  const { thisBot, aboutYou } = await memory.list({ botId: id });
  const saved = [...thisBot, ...aboutYou];
  expect(saved).not.toEqual([]);
  for (const { path } of saved) await memory.remove({ botId: id, path });

  const after = await bot.ask(id, question);
  expect(after.failure).toBeNull();
  expect(after.answer).toMatch(/\d/);
  expect(after.answer).not.toMatch(/\|\s*:?-{2,}/);
}, 240_000);
