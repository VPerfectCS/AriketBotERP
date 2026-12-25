import {
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  formatFileSize,
} from "@ui-sdk/react/file-input";

import { IconFile, IconXmark } from "~/design-system/icons";

/** The files that go with the next message, each with a way to take it off again. */
export function ChosenFiles() {
  return (
    <FileInputList
      aria-label="Files to send"
      className="flex flex-wrap gap-1.5 px-1 empty:hidden"
    >
      <FileInputItem className="flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-surface py-1 pr-1 pl-2 text-label text-ink">
        {({ file }) => (
          <>
            <IconFile className="size-4 shrink-0 text-ink-secondary" />
            <span className="max-w-48 truncate">{file.name}</span>
            <span className="shrink-0 text-ink-tertiary">
              {formatFileSize(file.size)}
            </span>
            <FileInputItemRemove className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-ink-secondary hover:text-ink">
              <IconXmark className="size-3.5" />
            </FileInputItemRemove>
          </>
        )}
      </FileInputItem>
    </FileInputList>
  );
}
