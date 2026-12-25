import "server-only";
import { APICallError, type LanguageModelMiddleware } from "ai";
import { log } from "~/server/clients/log";

type Params = Parameters<
  NonNullable<LanguageModelMiddleware["transformParams"]>
>[0]["params"];
type UserContent = Extract<
  Params["prompt"][number],
  { role: "user" }
>["content"];
type FilePart = Extract<UserContent[number], { type: "file" }>;
type Reads = { images: boolean; pdfs: boolean };

const maxTextLength = 60_000;
// What a service answers to a file it can't take. Its own problems have other numbers.
const refusals = [400, 413, 415, 422];

const isText = ({ mediaType }: FilePart) => mediaType.startsWith("text/");
const nameOf = ({ filename }: FilePart) => filename ?? "file";

const textOf = ({ data }: FilePart) => {
  if (data.type === "text") return data.text;
  if (data.type !== "data") return "";
  return typeof data.data === "string"
    ? Buffer.from(data.data, "base64").toString("utf8")
    : new TextDecoder().decode(data.data);
};

/** A text file as words every AI can read, marked off so that it is not taken for the person's own. */
const asText = (part: FilePart) => {
  const whole = textOf(part).replaceAll(
    /<\/?attached_file/gi,
    "(attached_file",
  );
  const cut =
    whole.length > maxTextLength
      ? `\nThis file is longer: only the first ${maxTextLength} of its ${whole.length} characters are given. Tell your owner that.`
      : "";
  return `<attached_file name="${nameOf(part)}">\n${whole.slice(0, maxTextLength)}\n</attached_file>${cut}`;
};

const unreadable = (part: FilePart) => {
  const kind = part.mediaType === "application/pdf" ? "PDF files" : "pictures";
  return `[Attached: "${nameOf(part)}". The AI service set up here can't read ${kind}, so you have not seen its content. Answer that you can't read ${kind}, and that they can type or paste the text, attach it as a TXT or CSV file, or ask an administrator to choose another AI in Settings.]`;
};
const refused = (part: FilePart) =>
  `[Attached: "${nameOf(part)}". The AI service refused it, so you have not seen its content: it may be damaged, locked with a password, too large or of a kind it doesn't read. Answer that you can't read this file, and that they can try a smaller or newly saved one, or paste the text.]`;

// Some services take only plain text, not a list of texts, so texts alone become one.
const joined = (content: UserContent): UserContent => {
  const texts = content.flatMap((part) =>
    part.type === "text" ? [part.text] : [],
  );
  return texts.length > 1 && texts.length === content.length
    ? [{ type: "text", text: texts.join("\n\n") }]
    : content;
};

const mapFiles = (
  params: Params,
  change: (part: FilePart) => string | null,
): Params => ({
  ...params,
  prompt: params.prompt.map((message) =>
    message.role === "user" &&
    message.content.some(({ type }) => type === "file")
      ? {
          ...message,
          content: joined(
            message.content.map((part) => {
              const text = part.type === "file" ? change(part) : null;
              return text === null ? part : { type: "text" as const, text };
            }),
          ),
        }
      : message,
  ),
});
const hasFiles = ({ prompt }: Params) =>
  prompt.some(
    (message) =>
      message.role === "user" &&
      message.content.some(({ type }) => type === "file"),
  );

/**
 * Gives a model only the files it can read. Text files go in as text; anything else it can't read, or that its service
 * refuses, becomes a note, so the bot says so instead of failing or answering as if there were no file.
 */
export const readableFiles = (reads: Reads): LanguageModelMiddleware => ({
  specificationVersion: "v4",
  transformParams: async ({ params }) =>
    mapFiles(params, (part) => {
      if (isText(part)) return asText(part);
      const canRead =
        part.mediaType === "application/pdf" ? reads.pdfs : reads.images;
      return canRead ? null : unreadable(part);
    }),
  wrapStream: async ({ doStream, model, params }) => {
    try {
      return await doStream();
    } catch (error) {
      const status = APICallError.isInstance(error) ? error.statusCode : null;
      // Meta calls a damaged PDF "temporarily unavailable" (503) every time, so that too is tried without files.
      const mayBeTheFile =
        typeof status === "number" &&
        (refusals.includes(status) || status >= 500);
      if (!hasFiles(params) || !mayBeTheFile) throw error;
      log.warn("The AI refused a message with files, so it goes without them", {
        statusCode: status,
      });
      return model.doStream(mapFiles(params, refused));
    }
  },
});
