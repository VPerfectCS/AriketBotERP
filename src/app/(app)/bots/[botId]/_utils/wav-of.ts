const sampleRate = 16_000;
const headerLength = 44;

/** Samples between -1 and 1 as a WAV file: one channel, 16 kHz, 16 bits. */
export const wavOf = (samples: Float32Array) => {
  const view = new DataView(new ArrayBuffer(headerLength + samples.length * 2));
  const write = (at: number, text: string) =>
    [...text].forEach((letter, index) =>
      view.setUint8(at + index, letter.charCodeAt(0)),
    );
  write(0, "RIFF");
  view.setUint32(4, view.byteLength - 8, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) =>
    view.setInt16(
      headerLength + index * 2,
      Math.round(Math.max(-1, Math.min(1, sample)) * 0x7fff),
      true,
    ),
  );
  return new Blob([view], { type: "audio/wav" });
};

/** What the browser recorded, in whatever format it likes, as WAV: the one format every speech service takes. */
export const recordingAsWav = async (recording: Blob, maxSeconds: number) => {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(
      await recording.arrayBuffer(),
    );
    const seconds = Math.min(decoded.duration, maxSeconds);
    const offline = new OfflineAudioContext(
      1,
      Math.max(1, Math.floor(seconds * sampleRate)),
      sampleRate,
    );
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return wavOf((await offline.startRendering()).getChannelData(0));
  } finally {
    await context.close();
  }
};
