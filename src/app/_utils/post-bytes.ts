import { offlineMessage } from "~/app/_utils/offline-message";

type Answer = { ok: true; body: unknown } | { ok: false; message: string };

/** Sends a file or recording to this app's own server, which tRPC can't carry, and gives back its answer or its sentence. */
export const postBytes = async (
  url: string,
  body: Blob,
  headers: Record<string, string> = {},
): Promise<Answer> => {
  try {
    // oxlint-disable-next-line botstack/no-raw-fetch -- raw bytes; tRPC here speaks JSON only.
    const response = await fetch(url, { method: "POST", body, headers });
    if (response.ok) return { ok: true, body: await response.json() };
    // This app answers a failure in one plain sentence; a web server in front of it answers with a page.
    const isOurs = response.headers
      .get("content-type")
      ?.startsWith("text/plain");
    const fallback =
      response.status === 413
        ? "The web server in front of this app refused that size. Try something smaller."
        : offlineMessage;
    return { ok: false, message: isOurs ? await response.text() : fallback };
  } catch {
    return { ok: false, message: offlineMessage };
  }
};
