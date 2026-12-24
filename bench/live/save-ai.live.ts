import { expect, it } from "vitest";
import { db } from "~/server/db";
import { saveAiSettings } from "~/server/settings/ai-settings";

// Puts the developer's own AI keys, encrypted, into the local app: pnpm bench save-ai
it("saves the AI keys of this computer", async () => {
  await saveAiSettings(db, "main", {
    provider: "meta",
    model: "muse-ember-1.1",
    baseUrl: null,
    apiKey: process.env.META_API_KEY ?? "",
  });
  await saveAiSettings(db, "fallback", {
    provider: "openai",
    model: "gpt-5.4-mini",
    baseUrl: null,
    apiKey: process.env.OPENAI_API_KEY ?? "",
  });
  expect(await db.appSettings.count()).toBe(1);
});
