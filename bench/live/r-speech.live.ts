// Real speech through each service with a key. Record en.wav and hi.wav into bench/run/samples first (16 kHz, mono, 16 bits):
// "How many open quotations does customer 45 have for Bench Pump 3?" and "इस महीने कितने सेल्स ऑर्डर कन्फर्म हुए?"
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { speechProviders } from "~/server/settings/speech-providers.schema";
import { testSpeech } from "~/server/speech/test-speech";
import { transcribe } from "~/server/speech/transcribe";
import { toneWav } from "~/server/speech/wav";

const sample = (name: string) =>
  new URL(`../run/samples/${name}.wav`, import.meta.url);
const services = [
  { provider: "sarvam", apiKey: process.env.SARVAM_API_KEY },
  { provider: "openai", apiKey: process.env.OPENAI_API_KEY },
  { provider: "gemini", apiKey: process.env.GEMINI_API_KEY },
] as const;

describe.each(services)("speech, $provider", ({ provider, apiKey = "" }) => {
  const connection = {
    provider,
    apiKey,
    model: speechProviders[provider].defaultModel,
  };
  const hear = (wav: Uint8Array<ArrayBuffer>) =>
    transcribe(connection, wav, AbortSignal.timeout(20_000));

  it.skipIf(!existsSync(sample("en")))(
    "writes English down",
    async () => {
      const text = await hear(new Uint8Array(readFileSync(sample("en"))));
      expect(text).toMatch(/quotations.*(45|forty).*pump/i);
    },
    30_000,
  );

  it.skipIf(!existsSync(sample("hi")))(
    "writes Hindi down",
    async () => {
      const text = await hear(new Uint8Array(readFileSync(sample("hi"))));
      expect(text).toMatch(/महीने|mahine/i);
    },
    30_000,
  );

  it("hears no words in a tone, and passes the Settings test", async () => {
    // Gemini makes words up for a tone; the person sees them before sending.
    if (provider !== "gemini") expect(await hear(toneWav())).toBe("");
    expect(await testSpeech(connection)).toMatchObject({ ok: true });
  }, 30_000);

  it("a wrong key is named as such", async () => {
    expect(await testSpeech({ ...connection, apiKey: "wrong" })).toMatchObject({
      ok: false,
      message: expect.stringMatching(/key/),
    });
  }, 30_000);
});
