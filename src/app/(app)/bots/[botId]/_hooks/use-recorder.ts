import { useCallback, useRef, useState } from "react";
import { z } from "zod";

import { recordingAsWav } from "~/app/(app)/bots/[botId]/_utils/wav-of";
import { postBytes } from "~/app/_utils/post-bytes";

type Session = {
  stream?: MediaStream;
  recorder?: MediaRecorder;
  timer?: ReturnType<typeof setInterval>;
  dropped: boolean;
};
const spoken = z.object({ text: z.string() });

const problemOf = (error: unknown) => {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError")
    return "The browser doesn't allow the microphone here. Allow it for this site, then try again.";
  if (name === "NotFoundError") return "No microphone was found.";
  return "The microphone couldn't be used. Another app may be using it.";
};

const release = (session: Session | null) => {
  if (session === null) return;
  clearInterval(session.timer);
  session.stream?.getTracks().forEach((track) => track.stop());
};

/** Records until stopped or `maxSeconds`, then gives the words to `onText`. Leaving the page drops the recording. */
export const useRecorder = ({
  maxSeconds,
  onText,
  onProblem,
}: {
  maxSeconds: number;
  onText: (text: string) => void;
  onProblem: (problem: string | null) => void;
}) => {
  const [state, setState] = useState<"idle" | "recording" | "writing">("idle");
  const [seconds, setSeconds] = useState(0);
  const current = useRef<Session | null>(null);

  const writeDown = async (session: Session, recording: Blob) => {
    setState("writing");
    const answer = await recordingAsWav(recording, maxSeconds)
      .then((wav) => postBytes("/api/speech", wav))
      .catch(() => ({
        ok: false as const,
        message: "That recording can't be used. Record it again.",
      }));
    if (session.dropped) return;
    current.current = null;
    setState("idle");
    if (answer.ok) onText(spoken.parse(answer.body).text);
    else onProblem(answer.message);
  };

  const start = async () => {
    if (current.current !== null) return;
    onProblem(null);
    if (typeof navigator.mediaDevices?.getUserMedia !== "function") {
      onProblem("The microphone needs a secure (https) address.");
      return;
    }
    const session: Session = { dropped: false };
    current.current = session;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      session.stream = stream;
      // Left the page, or cancelled, while the browser was still asking.
      if (session.dropped) {
        release(session);
        return;
      }
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      session.recorder = recorder;
      recorder.ondataavailable = ({ data }) => chunks.push(data);
      recorder.onstop = () => {
        release(session);
        if (!session.dropped)
          void writeDown(
            session,
            new Blob(chunks, { type: recorder.mimeType }),
          );
      };
      recorder.start();
      const startedAt = Date.now();
      setSeconds(0);
      setState("recording");
      session.timer = setInterval(() => {
        const passed = (Date.now() - startedAt) / 1000;
        setSeconds(Math.floor(passed));
        if (passed >= maxSeconds && recorder.state === "recording")
          recorder.stop();
      }, 200);
    } catch (error) {
      release(session);
      current.current = null;
      setState("idle");
      if (!session.dropped) onProblem(problemOf(error));
    }
  };

  const stop = () => {
    const recorder = current.current?.recorder;
    if (recorder?.state === "recording") recorder.stop();
  };

  const drop = useCallback(() => {
    const session = current.current;
    if (session === null) return;
    session.dropped = true;
    current.current = null;
    if (session.recorder?.state === "recording") session.recorder.stop();
    release(session);
  }, []);
  const cancel = () => {
    drop();
    setState("idle");
  };
  /** For the element the recording belongs to: when it goes, so does the recording. */
  const ref = useCallback(() => drop, [drop]);

  return { state, seconds, start, stop, cancel, ref };
};
