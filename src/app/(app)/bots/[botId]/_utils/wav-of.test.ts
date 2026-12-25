import { describe, expect, it } from "vitest";
import { wavOf } from "~/app/(app)/bots/[botId]/_utils/wav-of";
import { wavSeconds } from "~/server/speech/wav";

describe("wavOf", () => {
  it("makes the recording the server accepts", async () => {
    const wav = wavOf(new Float32Array(32_000).fill(2));
    const bytes = new Uint8Array(await wav.arrayBuffer());
    expect(wavSeconds(bytes)).toBe(2);
    // Too loud is cut off, never wrapped around.
    expect(new DataView(bytes.buffer).getInt16(44, true)).toBe(32_767);
  });
});
