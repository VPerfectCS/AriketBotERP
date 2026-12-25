import { z } from "zod";

const decoded = z.string().transform((text, context) => {
  try {
    return decodeURIComponent(text);
  } catch {
    context.addIssue({ code: "custom", message: "not URL-encoded" });
    return z.NEVER;
  }
});

/** The name travels URL-encoded in a header, which only takes ASCII. */
export const uploadRequest = z.object({
  botId: z.string().min(1).max(64),
  name: decoded.pipe(z.string().min(1).max(500)),
});

/** What an upload answers: the message part that refers to the file. */
export const uploadedFile = z.object({
  url: z.string(),
  mediaType: z.string(),
  filename: z.string(),
});
