export const eventTimeZone = "Asia/Kolkata";
export const officialEventDates = ["2027-01-07", "2027-01-09"] as const;
export type EventDates = readonly [string, string];

const dayMs = 86_400_000;
const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: eventTimeZone,
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});
const timeFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: eventTimeZone,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function istTimestamp(date: string, time = "00:00") {
  return Date.parse(`${date}T${time}+05:30`);
}

export function isEventDate(date: string) {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)
    && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0, 10) === date;
}

export function isEventTime(time: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

// Admin deadline inputs use datetime-local values ("YYYY-MM-DDTHH:mm") that are
// always interpreted in IST, matching the rest of the event schedule.
export function isIstDeadlineInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  const [date, time] = value.split("T");
  return isEventDate(date) && isEventTime(time);
}

export function parseIstDeadline(value: string | undefined | null): number | null {
  if (!value || !isIstDeadlineInput(value)) return null;
  const time = Date.parse(`${value}:00+05:30`);
  return Number.isFinite(time) ? time : null;
}

const istDeadlineLabelFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: eventTimeZone,
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function istDeadlineLabel(timestamp: number) {
  return `${istDeadlineLabelFormat.format(timestamp)} IST`;
}

function ordinal(day: number) {
  const suffix = day >= 11 && day <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th";
  return `${day}${suffix}`;
}

export function eventDateParts(date: string) {
  const parts = dateFormatter.formatToParts(istTimestamp(date));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  const weekday = part("weekday");
  const day = part("day");
  const month = part("month");
  const year = part("year");
  const short = `${ordinal(Number(day))} ${month} ${year}`;
  return { weekday, month, day: day.padStart(2, "0"), year, short, long: `${weekday}, ${short}` };
}

export function formatEventDates(dates: EventDates) {
  const [first, second] = dates.map(eventDateParts);
  const sameMonth = first.month === second.month && first.year === second.year;
  return `${sameMonth ? ordinal(Number(first.day)) : first.short} & ${second.short}`;
}

export function formatEventTime(time: string) {
  return timeFormatter.format(istTimestamp(officialEventDates[0], time)).toUpperCase();
}

export function eventCountdownState(dates: EventDates, now: number) {
  const [first, second] = dates.map((date) => istTimestamp(date));
  const remaining = (target: number) => Math.max(0, Math.ceil((target - now) / 1000));

  if (now < first) return { phase: "upcoming", remainingSeconds: remaining(first) } as const;
  if (now < first + dayMs) return { phase: "first-day", remainingSeconds: remaining(second) } as const;
  if (now < second) return { phase: "between", remainingSeconds: remaining(second) } as const;
  if (now < second + dayMs) return { phase: "second-day", remainingSeconds: null } as const;
  return { phase: "concluded", remainingSeconds: null } as const;
}
