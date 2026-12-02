// The habits of a day: which habits are due on a date and how each one is going.
// This is what the main screen shows (RF-12, RF-13).

import { roundAmount } from "./amounts";
import { weekdayOf, type LocalDate } from "./dates";
import type { Entry } from "./entries";
import { type Habit, type HabitVersion } from "./habits";
import { versionOn } from "./versions";
import { type Amounts, type TrackedType } from "./tracked";
import { isScheduledOn } from "./schedule";

export interface DayHabit {
  readonly habit: Habit;
  /** The configuration in force that day, which may differ from the current one. */
  readonly version: HabitVersion;
  /** What is recorded that day: 0 if there is nothing. */
  readonly value: number;
  readonly done: boolean;
}

/**
 * A boolean habit, weekly goal or long-term goal is done when it is marked; a quantitative one,
 * when the accumulated amount reaches the target in force then (RF-16, RF-47, RF-59). A limit
 * one is not done by what is recorded: see `isTrackedDone`.
 */
export function isDone(
  type: Exclude<TrackedType, "limit">,
  version: Pick<Amounts, "target">,
  value: number,
): boolean {
  if (type === "boolean") return value >= 1;
  return version.target !== null && value >= version.target;
}

/**
 * What can still be consumed of a limit habit, weekly goal or long-term goal: its target minus
 * what is recorded, negative once the target is exceeded (RF-64).
 */
export function availableOf(
  version: Pick<Amounts, "target">,
  value: number,
): number {
  return roundAmount((version.target ?? 0) - value);
}

/** Whether a limit one has more recorded than its target (RF-64). Reaching it is fine. */
export function isOverLimit(
  version: Pick<Amounts, "target">,
  value: number,
): boolean {
  return availableOf(version, value) < 0;
}

/**
 * Whether a habit, weekly goal or long-term goal is done, given whether what it is measured by
 * (its day, its week or its deadline) is `over`. A limit one is only done once it is over, if
 * it was not exceeded: until then there is still something to do, holding back (RF-64).
 */
export function isTrackedDone(
  type: TrackedType,
  version: Pick<Amounts, "target">,
  value: number,
  over: boolean,
): boolean {
  if (type === "limit") return over && !isOverLimit(version, value);
  return isDone(type, version, value);
}

/**
 * How much of a habit, weekly goal or long-term goal is done, from 0 to 1 (RF-13). A boolean one
 * is either not done or done; a quantitative one goes up with the amount and stays at 1 past the
 * target. A limit one goes the other way: it starts full and empties with what is consumed
 * (RF-64).
 */
export function progressOf(
  type: TrackedType,
  version: Pick<Amounts, "target">,
  value: number,
): number {
  if (type === "limit") {
    if (version.target === null) return 0;
    return Math.max(0, availableOf(version, value)) / version.target;
  }
  if (isDone(type, version, value)) return 1;
  if (type === "boolean" || version.target === null) return 0;
  return value / version.target;
}

// A one-off habit is retired after its day (RF-06). An archived habit stops appearing after the
// day it was archived. On that day it only appears if it has an entry, so that no history is
// hidden. An entry brought back to 0 counts: if unmarking it hid the habit, it could not be
// marked again (RF-10).
function isRetiredOn(habit: Habit, date: LocalDate, hasEntry: boolean) {
  if (!habit.recurring && date > habit.createdOn) return true;
  if (habit.archivedOn === null || date < habit.archivedOn) return false;
  return date > habit.archivedOn || !hasEntry;
}

function groupBy<T>(items: readonly T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
}

/**
 * The first day after `date` on which one of `habits` starts, or null if none is still to
 * start. A search through the coming days jumps there: nothing new can be due before (RF-06).
 */
export function nextStartAfter(
  habits: readonly Habit[],
  date: LocalDate,
): LocalDate | null {
  let next: LocalDate | null = null;
  for (const { createdOn } of habits) {
    if (createdOn > date && (next === null || createdOn < next)) {
      next = createdOn;
    }
  }
  return next;
}

/**
 * The habits shown on `date`, in the order of `habits`: those created on or before that day,
 * not retired by archiving or by being one-off, and scheduled for that weekday in the version in force then or
 * with an entry that day, so that changing the scheduled days hides nothing already recorded
 * (RF-09, RF-12, RF-17). It works the same for past, present and future days; `today` only
 * tells whether the day of a limit habit is over (RF-64).
 */
export function habitsForDay(
  data: {
    readonly habits: readonly Habit[];
    readonly versions: readonly HabitVersion[];
    readonly entries: readonly Entry[];
  },
  date: LocalDate,
  today: LocalDate,
): DayHabit[] {
  const versionsByHabit = versionsByHabitOf(data.versions);
  const valueByHabit = new Map(
    data.entries
      .filter((e) => e.date === date)
      .map((e) => [e.habitId, e.value]),
  );

  const dayHabits: DayHabit[] = [];
  for (const habit of data.habits) {
    const dayHabit = habitOnDay(
      habit,
      versionsByHabit.get(habit.id) ?? [],
      valueByHabit.get(habit.id),
      date,
      today,
    );
    if (dayHabit !== null) dayHabits.push(dayHabit);
  }
  return dayHabits;
}

/** The versions of each habit, by the id of the habit. */
export function versionsByHabitOf(
  versions: readonly HabitVersion[],
): Map<string, HabitVersion[]> {
  return groupBy(versions, (v) => v.habitId);
}

/**
 * How `habit` is on `date`, or null if it is not shown that day: the rule of `habitsForDay` for
 * a single habit. `versions` are those of the habit, and `value` what is recorded that day, or
 * undefined if it has no entry. The statistics count the days with the same rule (ADR-0031).
 */
export function habitOnDay(
  habit: Habit,
  versions: readonly HabitVersion[],
  value: number | undefined,
  date: LocalDate,
  today: LocalDate,
): DayHabit | null {
  if (habit.createdOn > date) return null;

  const hasEntry = value !== undefined;
  if (isRetiredOn(habit, date, hasEntry)) return null;

  const version = versionOn(versions, date);
  if (version === null) return null;
  if (!hasEntry && !isScheduledOn(version.scheduledDays, weekdayOf(date))) {
    return null;
  }

  const recorded = value ?? 0;
  return {
    habit,
    version,
    value: recorded,
    done: isTrackedDone(habit.type, version, recorded, date < today),
  };
}

/**
 * The habits of `date` that reminders and digests warn about: those scheduled that day. A habit
 * shown only because it has an entry is left out: they only warn on its scheduled days (RF-23,
 * RF-37). Limit habits are left out too: there is nothing to do at a time, and the digest
 * would come every day (RF-22, RF-37). Without them, `today` changes nothing, so the day
 * itself stands for it: these days are never past.
 */
export function scheduledHabitsForDay(
  data: Parameters<typeof habitsForDay>[0],
  date: LocalDate,
): DayHabit[] {
  const weekday = weekdayOf(date);
  return habitsForDay(data, date, date).filter(
    ({ habit, version }) =>
      habit.type !== "limit" && isScheduledOn(version.scheduledDays, weekday),
  );
}
