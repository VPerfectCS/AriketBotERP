import { IconButton } from "~/design-system/components/button";
import { Tooltip } from "~/design-system/components/tooltip";
import { IconCheck, IconMic } from "~/design-system/icons";

/** Starts a recording, and ends it so that its words appear in the message box. */
export function MicButton({
  state,
  onStart,
  onStop,
}: {
  state: "idle" | "recording" | "writing";
  onStart: () => void;
  onStop: () => void;
}) {
  const recording = state === "recording";
  const label = recording ? "Finish and write it down" : "Speak";
  return (
    <Tooltip content={label}>
      <IconButton
        size="md"
        variant={recording ? "secondary" : "ghost"}
        aria-label={label}
        className="rounded-full"
        loading={state === "writing"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={recording ? onStop : onStart}
      >
        {recording ? <IconCheck /> : <IconMic />}
      </IconButton>
    </Tooltip>
  );
}
