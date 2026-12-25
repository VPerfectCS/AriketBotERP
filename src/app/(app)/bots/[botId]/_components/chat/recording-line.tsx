import { Button } from "~/design-system/components/button";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Shows above the message box that the microphone is on, for how long, and who will get the recording. */
export function RecordingLine({
  seconds,
  maxSeconds,
  service,
  onCancel,
}: {
  seconds: number;
  maxSeconds: number;
  service: string;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center gap-2 pl-4 text-label text-ink-secondary">
      <span className="size-2 shrink-0 animate-pulse rounded-full bg-critical" />
      <p className="min-w-0 flex-1 truncate">
        <span role="status">Listening.</span>{" "}
        <span className="tabular-nums">
          {clock(seconds)} of {clock(maxSeconds)}
        </span>{" "}
        <span className="text-ink-tertiary">{service} writes it down.</span>
      </p>
      <Button size="xs" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
