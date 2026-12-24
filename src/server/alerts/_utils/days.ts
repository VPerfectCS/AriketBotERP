import "server-only";

/** Today's date (yyyy-mm-dd) where the person is, moved by `offset` days. */
export const dayIn = (timezone: string, now: Date, offset = 0) => {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
};
