"use client";

import {
  toLabel,
  TokenInput,
  TokenInputEditor,
  type createTokenInputController,
} from "@ui-sdk/react/token-input";
import type { FileUIPart } from "ai";
import { announce } from "@ui-sdk/core";
import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
  type FileRejection,
} from "@ui-sdk/react/file-input";
import { useRef, useState } from "react";

import { ChosenFiles } from "~/app/(app)/bots/[botId]/_components/chat/chosen-files";
import { MicButton } from "~/app/(app)/bots/[botId]/_components/chat/mic-button";
import { RecordingLine } from "~/app/(app)/bots/[botId]/_components/chat/recording-line";
import { useRecorder } from "~/app/(app)/bots/[botId]/_hooks/use-recorder";
import { uploadFile } from "~/app/(app)/bots/[botId]/_utils/upload-file";
import { composerInput } from "~/app/(app)/bots/[botId]/_components/chat/composer.schema";
import {
  quotePreview,
  withQuote,
} from "~/app/(app)/bots/[botId]/_utils/reply-quote";
import { IconButton } from "~/design-system/components/button";
import { Tooltip } from "~/design-system/components/tooltip";
import { cx } from "~/design-system/lib/cx";
import {
  IconArrowUp,
  IconPaperclip,
  IconReply,
  IconStop,
  IconXmark,
} from "~/design-system/icons";
import {
  acceptedFiles,
  maxFileBytes,
  maxFiles,
} from "~/server/files/files.schema";
import type { Microphone } from "~/server/settings/speech-settings";

const refusalOf = ({ file, reasons }: FileRejection) => {
  if (reasons.includes("too-many-files"))
    return `You can attach up to ${maxFiles} files to one message.`;
  if (reasons.includes("file-too-large"))
    return `${file.name} is too large. The limit is 10 MB.`;
  if (reasons.includes("file-too-small")) return `${file.name} is empty.`;
  return `${file.name} can't be attached. Use a picture, a PDF, or a MD, TXT or CSV file.`;
};

/**
 * Where you write to the bot: one rounded field with its button inside. Enter sends and Shift+Enter starts a
 * new line (the token input's own keys); while a reply streams the button stops it, as Escape does.
 * A reply shows what it quotes above the field until it is sent or dismissed, and so do files. Speech becomes text here.
 */
export function Composer({
  botId,
  botName,
  microphone,
  busy,
  streaming,
  stopping,
  onSend,
  onStop,
  prompt,
  replyTo,
  onCancelReply,
}: {
  botId: string;
  botName: string;
  microphone: Microphone | null;
  busy: boolean;
  streaming: boolean;
  stopping: boolean;
  /** `text` is empty when only files are sent. */
  onSend: (text: string, files: FileUIPart[]) => void;
  onStop: () => void;
  /** The field's controller, held by the chat so a Reply can focus it. */
  prompt: ReturnType<typeof createTokenInputController>;
  /** The message being replied to, quoted with what you send. */
  replyTo: string | null;
  onCancelReply: () => void;
}) {
  const [empty, setEmpty] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  // A file that already went up isn't sent twice when the next one fails.
  const uploaded = useRef(new Map<File, FileUIPart>());
  const recorder = useRecorder({
    maxSeconds: microphone?.maxSeconds ?? 0,
    onProblem: setProblem,
    onText: (text) => {
      const before = prompt.getLabel();
      prompt.insert(/\S$/.test(before) ? ` ${text}` : text, { at: "end" });
      prompt.focus({ at: "end" });
      announce(`Written down: ${text}`);
    },
  });

  const upload = async () => {
    for (const file of files) {
      if (uploaded.current.has(file)) continue;
      const result = await uploadFile(botId, file);
      if ("problem" in result) {
        setProblem(result.problem);
        return null;
      }
      uploaded.current.set(file, result.part);
    }
    return files.flatMap((file) => uploaded.current.get(file) ?? []);
  };

  const send = async () => {
    if (busy || uploading) return;
    const read = () => composerInput.safeParse({ text: prompt.getLabel() });
    const onlyFiles = files.length > 0 && prompt.getLabel().trim() === "";
    const checked = read();
    if (!checked.success && !onlyFiles) {
      setProblem(checked.error.issues[0]?.message ?? null);
      return;
    }
    setProblem(null);
    setUploading(true);
    const parts = await upload();
    setUploading(false);
    if (parts === null) return;
    // Read again: what was typed during the upload belongs to this message.
    const text = read().data?.text ?? "";
    onSend(replyTo === null ? text : withQuote(replyTo, text), parts);
    onCancelReply();
    uploaded.current.clear();
    setFiles([]);
    prompt.clear();
  };

  return (
    <div ref={recorder.ref} className="shrink-0 pb-4">
      {/* The same column as the thread, padding included, so the field lines up with the messages above it. */}
      <div className="mx-auto flex w-full max-w-page-narrow flex-col gap-1.5 px-4 sm:px-6">
        {replyTo === null ? null : (
          <div className="flex items-center gap-2 pl-4 text-label text-ink-secondary">
            <IconReply className="size-3.5 shrink-0" />
            <p className="min-w-0 flex-1 truncate">
              Replying to{" "}
              <span className="text-ink-tertiary">{quotePreview(replyTo)}</span>
            </p>
            <Tooltip content="Cancel reply">
              <IconButton
                size="xs"
                aria-label="Cancel reply"
                onMouseDown={(event) => event.preventDefault()}
                onClick={onCancelReply}
              >
                <IconXmark />
              </IconButton>
            </Tooltip>
          </div>
        )}
        {microphone === null || recorder.state !== "recording" ? null : (
          <RecordingLine
            seconds={recorder.seconds}
            maxSeconds={microphone.maxSeconds}
            service={microphone.service}
            onCancel={recorder.cancel}
          />
        )}
        <FileInput
          multiple
          accept={acceptedFiles}
          maxFiles={maxFiles}
          minSize={1}
          maxSize={maxFileBytes}
          value={files}
          disabled={uploading}
          onValueChange={(next) => {
            setFiles(next);
            setProblem(null);
          }}
          onReject={([first]) =>
            setProblem(first === undefined ? null : refusalOf(first))
          }
        >
          <FileInputDropzone
            target="document"
            pasteTarget="document"
            className="flex flex-col gap-1.5 rounded-3xl data-drag-accept:outline-2 data-drag-accept:outline-offset-4 data-drag-accept:outline-ink-tertiary data-drag-accept:outline-dashed"
          >
            <ChosenFiles />
            <TokenInput
              controller={prompt}
              onSubmit={() => void send()}
              onValueChange={(value) => {
                setEmpty(toLabel(value).trim() === "");
                setProblem(null);
              }}
            >
              <div
                // Quieter than the design system's field focus: in a chat the field holds focus most of the time,
                // so its edge only lifts a step instead of lighting up.
                className={cx(
                  "flex cursor-text items-end gap-2 rounded-3xl border border-line-strong bg-surface px-1.5 py-1.5 shadow-low transition-colors duration-100 focus-within:border-ink-tertiary",
                  problem !== null &&
                    "border-critical focus-within:border-critical",
                )}
                onClick={() => prompt.focus({ at: "end" })}
              >
                <Tooltip content="Attach files">
                  <FileInputTrigger
                    render={
                      <IconButton
                        size="md"
                        variant="ghost"
                        aria-label="Attach files"
                        className="rounded-full"
                      >
                        <IconPaperclip />
                      </IconButton>
                    }
                    onClick={(event) => event.stopPropagation()}
                  />
                </Tooltip>
                <TokenInputEditor
                  aria-label={`Message ${botName}`}
                  aria-invalid={problem !== null || undefined}
                  aria-describedby={
                    problem !== null ? "composer-problem" : undefined
                  }
                  placeholder={`Message ${botName}`}
                  className="max-h-48 min-h-6 flex-1 overflow-y-auto py-1 text-body-lg break-words whitespace-pre-wrap text-ink outline-none data-empty:before:pointer-events-none data-empty:before:text-ink-tertiary data-empty:before:content-[attr(aria-placeholder)]"
                />
                {microphone === null ? null : (
                  <MicButton
                    state={recorder.state}
                    onStart={() => void recorder.start()}
                    onStop={recorder.stop}
                  />
                )}
                {streaming ? (
                  <Tooltip content="Stop (Esc)">
                    <IconButton
                      size="md"
                      aria-label="Stop"
                      className="rounded-full"
                      loading={stopping}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={onStop}
                    >
                      <IconStop />
                    </IconButton>
                  </Tooltip>
                ) : (
                  <Tooltip content="Send">
                    <IconButton
                      size="md"
                      variant="primary"
                      aria-label="Send"
                      className="rounded-full"
                      disabled={busy || (empty && files.length === 0)}
                      loading={uploading}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => void send()}
                    >
                      <IconArrowUp />
                    </IconButton>
                  </Tooltip>
                )}
              </div>
            </TokenInput>
          </FileInputDropzone>
        </FileInput>
        {problem !== null ? (
          <p
            id="composer-problem"
            role="alert"
            className="pl-1 text-caption text-critical-ink"
          >
            {problem}
          </p>
        ) : null}
      </div>
    </div>
  );
}
