/** What the chat takes. Safe for the browser; the server checks again, from the bytes. */
export const maxFiles = 5;
export const maxFileBytes = 10 * 1024 * 1024;
export const acceptedFiles = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  ".pdf",
  ".md",
  ".txt",
  ".csv",
];

export const fileUrl = (id: string) => `/api/files/${id}`;
export const fileUrlPattern = /^\/api\/files\/[a-z0-9]{1,64}$/;
export const fileIdOf = (url: string) => url.split("/").at(-1) ?? "";
