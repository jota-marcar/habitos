// How the interface writes dates and amounts for the user, in Spanish.

import type { Month } from "@/domain/calendar";
import { weekdayOf, type LocalDate, type Weekday } from "@/domain/dates";
import type { Pace } from "@/domain/long-term-goals";
import { availableOf } from "@/domain/day";
import type { CompletionRate } from "@/domain/statistics";
import type { Amounts, TrackedType, TrackedColor } from "@/domain/tracked";
import type { Week } from "@/domain/weeks";

/** Initials of the weekdays, from Monday to Sunday. */
export const WEEKDAY_INITIALS: Readonly<Record<Weekday, string>> = {
  0: "L",
  1: "M",
  2: "X",
  3: "J",
  4: "V",
  5: "S",
  6: "D",
};

/** The names of the colors of a habit, as a screen reader says them (RF-06). */
export const TRACKED_COLOR_NAMES: Readonly<Record<TrackedColor, string>> = {
  red: "Rojo",
  orange: "Naranja",
  amber: "Ámbar",
  lime: "Lima",
  green: "Verde",
  teal: "Turquesa",
  cyan: "Cian",
  blue: "Azul",
  violet: "Violeta",
  fuchsia: "Fucsia",
  pink: "Rosa",
  gray: "Gris",
};

export const WEEKDAY_NAMES: Readonly<Record<Weekday, string>> = {
  0: "lunes",
  1: "martes",
  2: "miércoles",
  3: "jueves",
  4: "viernes",
  5: "sábado",
  6: "domingo",
};

const MONTH_ABBREVIATIONS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sept",
  "oct",
  "nov",
  "dic",
] as const;

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

function capitalized(text: string): string {
  return `${text[0].toUpperCase()}${text.slice(1)}`;
}

/**
 * The title of the day view (RF-30): "Hoy", or the weekday and the date: "Martes, 10 nov".
 * A day of another year says which: "Domingo, 3 ene 2027".
 */
export function formatDayTitle(date: LocalDate, today: LocalDate): string {
  if (date === today) return "Hoy";
  const [year, month, day] = date.split("-").map(Number);
  const weekday = capitalized(WEEKDAY_NAMES[weekdayOf(date)]);
  const short = `${weekday}, ${day} ${MONTH_ABBREVIATIONS[month - 1]}`;
  return date.slice(0, 4) === today.slice(0, 4) ? short : `${short} ${year}`;
}

/**
 * The dates of a week (RF-40): "16–22 nov", or "30 nov – 6 dic" across two months. A week of
 * another year says which: "5–11 ene 2027", and one across two years says both.
 */
export function formatWeekRange(
  { start, end }: Week,
  today: LocalDate,
): string {
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const [endYear, endMonth, endDay] = end.split("-").map(Number);
  const startMonthName = MONTH_ABBREVIATIONS[startMonth - 1];
  const last = `${endDay} ${MONTH_ABBREVIATIONS[endMonth - 1]}`;
  if (startYear !== endYear) {
    return `${startDay} ${startMonthName} ${startYear} – ${last} ${endYear}`;
  }
  const year = String(endYear) === today.slice(0, 4) ? "" : ` ${endYear}`;
  return startMonth === endMonth
    ? `${startDay}–${last}${year}`
    : `${startDay} ${startMonthName} – ${last}${year}`;
}

/** The title of a month of the calendar (RF-18): "Noviembre 2026". */
export function formatMonthTitle({ year, month }: Month): string {
  return `${capitalized(MONTH_NAMES[month - 1])} ${year}`;
}

/** A date in full, as a screen reader says a day of the calendar: "12 de noviembre de 2026". */
export function formatFullDate(date: LocalDate): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day} de ${MONTH_NAMES[month - 1]} de ${year}`;
}

/**
 * What is left of a long-term goal until its deadline (RF-58): "quedan 40 días", "queda 1 día",
 * and "último día" on the deadline itself.
 */
export function formatDaysLeft(days: number): string {
  if (days === 0) return "último día";
  return days === 1 ? "queda 1 día" : `quedan ${days} días`;
}

/** The same, at the start of a line (RF-55): "Quedan 217 días". */
export function formatDaysLeftLine(days: number): string {
  return capitalized(formatDaysLeft(days));
}

/** An amount with a decimal comma and no trailing zeros: 1.5 → "1,5". */
export function formatAmount(value: number): string {
  return String(value).replace(".", ",");
}

/** How a quantitative habit or goal is going (RF-13, RF-46): "1,25 / 2 L". */
export function formatProgress(value: number, amounts: Amounts): string {
  const target = formatAmount(amounts.target ?? 0);
  return `${formatAmount(value)} / ${target} ${amounts.unit ?? ""}`.trim();
}

/**
 * How a limit habit or goal is going (RF-13): what is still available, "2 / 3 dulces", or how
 * much the target was exceeded by, "+1 / 3 dulces".
 */
export function formatLimitProgress(value: number, amounts: Amounts): string {
  const available = availableOf(amounts, value);
  const shown =
    available < 0 ? `+${formatAmount(-available)}` : formatAmount(available);
  const target = formatAmount(amounts.target ?? 0);
  return `${shown} / ${target} ${amounts.unit ?? ""}`.trim();
}

/** How a habit or goal of `type` is going, or null if it is of sí o no (RF-13, RF-46). */
export function formatTrackedProgress(
  type: TrackedType,
  value: number,
  amounts: Amounts,
): string | null {
  if (type === "boolean") return null;
  return type === "limit"
    ? formatLimitProgress(value, amounts)
    : formatProgress(value, amounts);
}

/**
 * How a long-term goal of `type` is going against its pace (RF-62): "al día", "2 libros por
 * detrás" or "3 libros por delante"; a limit one, "40 € de más" or "60 € de margen".
 */
export function formatPace(
  pace: Pace,
  type: TrackedType,
  unit: string | null,
): string {
  if (pace.kind === "on_pace") return "al día";
  const amount = `${formatAmount(pace.amount)} ${unit ?? ""}`.trim();
  const behind = pace.kind === "behind";
  if (type === "limit") return `${amount} ${behind ? "de más" : "de margen"}`;
  return `${amount} ${behind ? "por detrás" : "por delante"}`;
}

/**
 * A whole percent (RF-67): "82 %", with a space that does not break, so that the sign never
 * goes to another line.
 */
export function formatPercent(percent: number): string {
  return `${percent}\u00a0%`;
}

/** The times a completion rate is based on (RF-67): "96 de 120". */
export function formatRateCount(rate: CompletionRate): string {
  return `${rate.done} de ${rate.due}`;
}
