import "server-only";
import { RecordingInvalidError } from "~/server/speech/errors";

const headerLength = 44;
const byteRate = 32_000;

/** Seconds in a plain WAV recording as the chat page makes it: one channel, 16 kHz, 16 bits. */
export const wavSeconds = (bytes: Uint8Array) => {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const isWav =
    file.length > headerLength &&
    file.toString("latin1", 0, 4) === "RIFF" &&
    file.toString("latin1", 8, 16) === "WAVEfmt " &&
    file.readUInt32LE(28) === byteRate;
  if (!isWav) throw new RecordingInvalidError();
  return (file.length - headerLength) / byteRate;
};

// About 1% of full volume: a room with nobody speaking stays below it.
const quiet = 330;

/** Nobody can be heard in it. Checked here, because a service may invent words for silence. */
export const isSilent = (wav: Uint8Array) => {
  const file = Buffer.from(wav.buffer, wav.byteOffset, wav.byteLength);
  return !Array.from(
    { length: Math.floor((file.length - headerLength) / 2) },
    (_, index) => Math.abs(file.readInt16LE(headerLength + index * 2)),
  ).some((sample) => sample > quiet);
};

export const wavBytes = (seconds: number) => headerLength + seconds * byteRate;

/** One second of a quiet tone, to see that a service takes the key and the model. */
export const toneWav = () => {
  const file = Buffer.alloc(wavBytes(1));
  file.write("RIFF", 0, "latin1");
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVEfmt ", 8, "latin1");
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(16_000, 24);
  file.writeUInt32LE(byteRate, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write("data", 36, "latin1");
  file.writeUInt32LE(file.length - headerLength, 40);
  Array.from({ length: 16_000 }).forEach((_, index) =>
    file.writeInt16LE(
      Math.round(2000 * Math.sin((index * 2 * Math.PI * 440) / 16_000)),
      headerLength + index * 2,
    ),
  );
  return new Uint8Array(file);
};
