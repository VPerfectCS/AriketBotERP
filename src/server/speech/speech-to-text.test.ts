import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  type SpeechProviderId,
  speechProviders,
} from "~/server/settings/speech-providers.schema";
import { saveSpeech } from "~/server/settings/speech-settings";
import { speechToText } from "~/server/speech/speech-to-text";
import { testSpeech } from "~/server/speech/test-speech";
import { toneWav, wavBytes } from "~/server/speech/wav";
import { createTestDb } from "~/server/testing/test-db";

const testDatabase = await createTestDb();
const { db } = testDatabase;
const service = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const enforceRateLimit = vi.fn(async () => undefined);
const send = (body: Uint8Array<ArrayBuffer>) =>
  speechToText(
    new Request("http://localhost/api/speech", { method: "POST", body }),
    "owner-1",
    { db, enforceRateLimit },
  );
const switchOn = (provider: SpeechProviderId) =>
  saveSpeech(db, {
    provider,
    model: speechProviders[provider].defaultModel,
    apiKey: "secret-key",
  });

beforeEach(async () => {
  await testDatabase.reset();
  service.mockReset();
  vi.stubGlobal("fetch", service);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(() => testDatabase.close());

describe("speech to text", () => {
  it("is refused while it is off, without calling anybody", async () => {
    const response = await send(toneWav());
    expect(response.status).toBe(412);
    expect(await response.text()).toMatch(/switched off/);
    expect(service).not.toHaveBeenCalled();
  });

  it.each([
    ["sarvam", { transcript: " Hello " }, "api-subscription-key", "secret-key"],
    ["openai", { text: "Hello" }, "authorization", "Bearer secret-key"],
    [
      "gemini",
      {
        candidates: [
          {
            content: {
              parts: [
                { text: "hm", thought: true },
                { text: '{"speech":true,"words":"Hello"}' },
              ],
            },
          },
        ],
      },
      "x-goog-api-key",
      "secret-key",
    ],
  ] as const)(
    "%s: gives back the words",
    async (provider, answer, header, key) => {
      await switchOn(provider);
      service.mockResolvedValue(Response.json(answer));
      const response = await send(toneWav());
      expect(await response.json()).toEqual({ text: "Hello" });
      const [url, init] = service.mock.calls[0] ?? [];
      expect(new Headers(init?.headers).get(header)).toBe(key);
      expect(url).not.toContain("secret-key");
      expect(enforceRateLimit).toHaveBeenCalledWith("speech", "owner-1");
    },
  );

  it("refuses what isn't a recording, or is too long", async () => {
    await switchOn("sarvam");
    expect((await send(new Uint8Array(500))).status).toBe(400);
    expect((await send(new Uint8Array(wavBytes(31)))).status).toBe(413);
    expect(service).not.toHaveBeenCalled();
  });

  it("sends no silence, because a service may invent words for it", async () => {
    await switchOn("gemini");
    const silence = toneWav().fill(0, 44);
    expect(await (await send(silence)).text()).toMatch(/couldn't hear/);
    expect(service).not.toHaveBeenCalled();
  });

  it("says so when nothing was heard or the service fails, without its words", async () => {
    await switchOn("sarvam");
    service.mockResolvedValueOnce(Response.json({ transcript: "" }));
    expect(await (await send(toneWav())).text()).toMatch(/couldn't hear/);
    service.mockResolvedValueOnce(new Response("raw secret", { status: 500 }));
    const failed = await send(toneWav());
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain("raw secret");
  });

  it("the test in Settings says why a service refused", async () => {
    const connection = {
      provider: "openai",
      model: "m",
      apiKey: "k",
    } as const;
    service.mockResolvedValueOnce(new Response("", { status: 401 }));
    expect(await testSpeech(connection)).toEqual({
      ok: false,
      message: "The service didn't accept this API key.",
    });
    service.mockResolvedValueOnce(Response.json({ text: "" }));
    expect(await testSpeech(connection)).toMatchObject({ ok: true });
  });
});
