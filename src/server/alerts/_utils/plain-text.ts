import "server-only";

/** A record's name as harmless text: anyone may have typed it in Odoo, so it can't become a link, markup or a second line. */
export const plainText = (value: unknown, limit = 80) =>
  String(value ?? "")
    .replaceAll(/[\\`*_[\]<>|#~\p{Cc}]/gu, " ")
    .replaceAll(/\s+/g, " ")
    .trim()
    .slice(0, limit);
