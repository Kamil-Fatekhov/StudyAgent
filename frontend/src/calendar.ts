import type { Profile } from "./api/client";

export const weekdays: { key: keyof Profile["available_minutes"]; name: string }[] = [
  { key: "monday", name: "Понедельник" },
  { key: "tuesday", name: "Вторник" },
  { key: "wednesday", name: "Среда" },
  { key: "thursday", name: "Четверг" },
  { key: "friday", name: "Пятница" },
  { key: "saturday", name: "Суббота" },
  { key: "sunday", name: "Воскресенье" },
];

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const monthYearFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function dateAtNoon(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

function formatToday(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timezone,
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function todayInZone(timezone: string) {
  try {
    return { date: formatToday(timezone), usedUtcFallback: false };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return { date: formatToday("UTC"), usedUtcFallback: true };
  }
}

export function addDays(date: string, days: number) {
  const result = dateAtNoon(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function weekStart(date: string) {
  const offset = (dateAtNoon(date).getUTCDay() + 6) % 7;
  return addDays(date, -offset);
}

export function shortDate(date: string) {
  return dateFormat.format(dateAtNoon(date));
}

export function weekRange(monday: string) {
  const sunday = addDays(monday, 6);
  const first =
    monday.slice(0, 7) === sunday.slice(0, 7) ? Number(monday.slice(-2)) : shortDate(monday);
  const last = monthYearFormat.format(dateAtNoon(sunday)).replace(/\sг\.$/u, "");
  return `${first} — ${last}`;
}

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} мин`;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}
