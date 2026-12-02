// The statistics (RF-66 to RF-70): how much the habits are done in a period. They count the
// due days of each habit: the finished days on which it is shown in the day view and is
// scheduled, decided with the same rule as the day view (ADR-0031). The patterns (RF-71) come
// later.

import {
  addDays,
  later,
  weekdayOf,
  type LocalDate,
  type Weekday,
} from "./dates";
import { habitOnDay, versionsByHabitOf } from "./day";
import type { Entry } from "./entries";
import type { Habit, HabitVersion } from "./habits";
import { compareNames } from "./list-order";
import { isScheduledOn } from "./schedule";
import { TRACKED_COLORS, type TrackedColor } from "./tracked";

/** The periods to choose from, in the order they are shown (RF-68). */
export const PERIODS = ["last30", "last90", "all"] as const;

export type Period = (typeof PERIODS)[number];

const PERIOD_DAYS: Readonly<Record<Exclude<Period, "all">, number>> = {
  last30: 30,
  last90: 90,
};

/**
 * The first day of `period`, or null if it has none: "all" starts with the first habit. Every
 * period ends yesterday, the last finished day (RF-68).
 */
export function periodStart(
  period: Period,
  today: LocalDate,
): LocalDate | null {
  if (period === "all") return null;
  return addDays(today, -PERIOD_DAYS[period]);
}

/** A day on which a habit is due, and whether it was done (RF-67). */
export interface DueDay {
  readonly habit: Habit;
  readonly date: LocalDate;
  readonly weekday: Weekday;
  readonly done: boolean;
}

/**
 * The due days of every habit from `from` (or from its start, if null) until yesterday, in the
 * order of `habits` and then by date (RF-67). A day is due if the habit is shown that day and it
 * is scheduled in the version in force then: a day shown only because it has an entry does not
 * count. Today never counts, and an archived or a one-off habit stops counting once retired.
 */
export function dueDays(
  data: {
    readonly habits: readonly Habit[];
    readonly versions: readonly HabitVersion[];
    readonly entries: readonly Entry[];
  },
  from: LocalDate | null,
  today: LocalDate,
): DueDay[] {
  const yesterday = addDays(today, -1);
  const versionsByHabit = versionsByHabitOf(data.versions);
  // The entries are grouped once, by habit and by day, instead of being searched for each day.
  const valuesByHabit = new Map<string, Map<LocalDate, number>>();
  for (const entry of data.entries) {
    const values = valuesByHabit.get(entry.habitId) ?? new Map();
    values.set(entry.date, entry.value);
    valuesByHabit.set(entry.habitId, values);
  }

  const days: DueDay[] = [];
  for (const habit of data.habits) {
    const versions = versionsByHabit.get(habit.id) ?? [];
    const values = valuesByHabit.get(habit.id);
    const first =
      from === null ? habit.createdOn : later(from, habit.createdOn);
    const last = lastDayOf(habit, yesterday);
    let weekday = weekdayOf(first);
    for (let date = first; date <= last; date = addDays(date, 1)) {
      const dayHabit = habitOnDay(
        habit,
        versions,
        values?.get(date),
        date,
        today,
      );
      if (
        dayHabit !== null &&
        isScheduledOn(dayHabit.version.scheduledDays, weekday)
      ) {
        days.push({ habit, date, weekday, done: dayHabit.done });
      }
      weekday = ((weekday + 1) % 7) as Weekday;
    }
  }
  return days;
}

// The last day a habit can be due before today: a one-off one only has its first day, and an
// archived one is not shown after the day it was archived (RF-06, RF-10).
function lastDayOf(habit: Habit, yesterday: LocalDate): LocalDate {
  let last = yesterday;
  if (!habit.recurring && habit.createdOn < last) last = habit.createdOn;
  if (habit.archivedOn !== null && habit.archivedOn < last) {
    last = habit.archivedOn;
  }
  return last;
}

/** How many of the due days were done (RF-67). */
export interface CompletionRate {
  readonly done: number;
  readonly due: number;
}

/**
 * The completion rate of `days`: of one habit or of several, adding up all their days, so that a
 * habit of a single day does not weigh as much as a daily one (RF-67).
 */
export function completionRate(days: readonly DueDay[]): CompletionRate {
  return { done: days.filter((day) => day.done).length, due: days.length };
}

/** The completion rate of `days` on each day of the week, from Monday to Sunday (RF-70). */
export function completionRateByWeekday(
  days: readonly DueDay[],
): CompletionRate[] {
  const rates = Array.from({ length: 7 }, () => ({ done: 0, due: 0 }));
  for (const day of days) {
    rates[day.weekday].due += 1;
    if (day.done) rates[day.weekday].done += 1;
  }
  return rates;
}

/**
 * A rate as a whole percent, or null if nothing was due (RF-67). It is only 100 if every day was
 * done and only 0 if none was: the rest is rounded without reaching them.
 */
export function roundedPercent(rate: CompletionRate): number | null {
  return rate.due === 0 ? null : wholePercent(rate);
}

function wholePercent({ done, due }: CompletionRate): number {
  if (done === due) return 100;
  if (done === 0) return 0;
  return Math.min(99, Math.max(1, Math.round((done / due) * 100)));
}

/** A habit of the list of the statistics (RF-69) and its detail (RF-70). */
export interface HabitStatistics {
  readonly habit: Habit;
  readonly rate: CompletionRate;
  /** The rate on each day of the week, from Monday to Sunday. */
  readonly byWeekday: readonly CompletionRate[];
}

/** What the statistics show of a period (RF-69). */
export interface Statistics {
  /** The color whose habits are shown, or null if all of them are. */
  readonly color: TrackedColor | null;
  /** The colors of the habits that count, in the order of the palette. */
  readonly colors: readonly TrackedColor[];
  /** The rate of the habits shown, one-off ones included. */
  readonly rate: CompletionRate;
  /**
   * The recurring habits shown, from the lowest rate to the highest and, if equal, by name. The
   * one-off ones count in `rate`, but they are not listed: they would fill the list with 0s and
   * 100s.
   */
  readonly habits: readonly HabitStatistics[];
}

/**
 * The statistics of the due days of a period, of the habits of `color` or of all of them if it
 * is null. A color that no habit counting in the period has goes back to all of them (RF-69).
 */
export function statisticsOf(
  days: readonly DueDay[],
  color: TrackedColor | null,
): Statistics {
  const counting = new Set(days.map((day) => day.habit.color));
  const shownColor = color !== null && counting.has(color) ? color : null;
  const shown =
    shownColor === null
      ? days
      : days.filter((day) => day.habit.color === shownColor);

  const daysByHabit = new Map<string, DueDay[]>();
  for (const day of shown) {
    if (!day.habit.recurring) continue;
    const habitDays = daysByHabit.get(day.habit.id) ?? [];
    habitDays.push(day);
    daysByHabit.set(day.habit.id, habitDays);
  }
  const habits = [...daysByHabit.values()].map((habitDays) => ({
    habit: habitDays[0].habit,
    rate: completionRate(habitDays),
    byWeekday: completionRateByWeekday(habitDays),
  }));
  // What is shown is what is compared: two habits at the same percent go by name. Every habit
  // listed has some due day.
  habits.sort(
    (a, b) =>
      wholePercent(a.rate) - wholePercent(b.rate) ||
      compareNames(a.habit.name, b.habit.name),
  );

  return {
    color: shownColor,
    colors: TRACKED_COLORS.filter((c) => counting.has(c)),
    rate: completionRate(shown),
    habits,
  };
}
