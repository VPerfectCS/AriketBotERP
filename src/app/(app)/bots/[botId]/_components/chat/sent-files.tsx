import type { FileUIPart } from "ai";

import { IconFile } from "~/design-system/icons";

/** The files of a sent message: pictures as pictures, anything else as a link that downloads it. */
export function SentFiles({ files }: { files: FileUIPart[] }) {
  return (
    <ul
      aria-label="Attached files"
      className="flex max-w-[75%] flex-wrap justify-end gap-2"
    >
      {files.map((file) => {
        const name = file.filename ?? "file";
        return (
          <li key={file.url} className="max-w-full">
            <a href={file.url} target="_blank" rel="noreferrer">
              {file.mediaType.startsWith("image/") ? (
                <img
                  src={file.url}
                  alt={name}
                  className="max-h-60 max-w-full rounded-xl border border-line object-contain"
                />
              ) : (
                <span className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-label text-ink">
                  <IconFile className="size-4 shrink-0 text-ink-secondary" />
                  <span className="min-w-0 truncate">{name}</span>
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
