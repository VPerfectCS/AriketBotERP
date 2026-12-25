import { DayStamp } from "~/app/(app)/bots/[botId]/_components/chat/day-stamp";

/** Where a new session began: the bot reads what is below it, and remembers the rest only through its memory. */
export function FreshLine({ at }: { at: Date }) {
  return (
    <div className="flex items-center gap-3 text-caption text-ink-secondary">
      <span aria-hidden className="h-px flex-1 bg-line" />
      <span className="flex flex-wrap justify-center gap-x-1.5">
        <span>New session</span>
        <DayStamp at={at} />
      </span>
      <span aria-hidden className="h-px flex-1 bg-line" />
    </div>
  );
}
