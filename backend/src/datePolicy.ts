/** Date-only plan rules use one configured calendar timezone. */
export const appTimeZone = process.env.APP_TIME_ZONE?.trim() || "Asia/Manila";

const calendarDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: appTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInAppTimeZone(now = new Date()): string {
  const parts = Object.fromEntries(
    calendarDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
