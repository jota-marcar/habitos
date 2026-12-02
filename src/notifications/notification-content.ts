// What each notification says (ADR-0005): the reminders with their buttons, the digests, the
// final notice and the snoozed reminders, and the identifiers that tell them apart. The planner
// decides which ones to schedule; this module only builds them.

import type { DayHabit } from "@/domain/day";
import type { PendingDigest } from "@/domain/digests";
import type { Habit } from "@/domain/habits";
import type { TrackedType } from "@/domain/tracked";
import type {
  GoalNeedingAttention,
  LongTermGoalDigest,
} from "@/domain/long-term-goal-digests";
import type { ProgressDigest } from "@/domain/progress-digests";
import {
  SNOOZE_MINUTES,
  finalNoticeMoment,
  showsGestureHint,
  snoozedTime,
  type GestureHint,
  type UpcomingReminder,
} from "@/domain/reminders";
import type { LocalDateTime, LocalTime } from "@/domain/times";
import type { WeekGoal } from "@/domain/weekly-goals";
import { formatAmount, formatDaysLeft } from "@/shared/format";
import type { Horizon } from "@/shared/horizon-request";

import type {
  NotificationButton,
  NotificationCategory,
  PlannedNotification,
} from "./notifier";

/** Every reminder of the window has an identifier that starts like this. */
export const REMINDER_PREFIX = "reminder.";

/** Every pending digest of the window has an identifier that starts like this (RF-37). */
const DIGEST_PREFIX = "digest.";

/** Every progress digest of the window has an identifier that starts like this (RF-49). */
const PROGRESS_PREFIX = "progress.";

/** Every long-term goal digest of the window has an identifier that starts like this (RF-63). */
const LONG_TERM_PREFIX = "long-term.";

/** Every snoozed notification has an identifier that starts like this. */
export const SNOOZE_PREFIX = "snooze.";

/**
 * The final notice (RF-51). There is only ever one, so a new one replaces it in place: if iOS
 * suspends the app halfway through, it is not left without it.
 */
export const FINAL_NOTICE_ID = "final-notice";

// The notifications the window owns: the snoozed ones are handled apart.
export const WINDOW_PREFIXES = [
  REMINDER_PREFIX,
  DIGEST_PREFIX,
  PROGRESS_PREFIX,
  LONG_TERM_PREFIX,
  FINAL_NOTICE_ID,
];

/** The page that tapping a notification opens: its own horizon (RF-26, RF-37, RF-49, RF-63). */
export function horizonOfNotification(id: string): Horizon {
  if (id.startsWith(PROGRESS_PREFIX)) return "weekly";
  if (id.startsWith(LONG_TERM_PREFIX)) return "longTerm";
  return "habits";
}

/** The buttons of the reminders (RF-25). */
export const BUTTONS = { done: "done", add: "add", snooze: "snooze" } as const;

const BOOLEAN_CATEGORY = "reminder_boolean";
const QUANTITATIVE_CATEGORY_PREFIX = "reminder_add_";
// The same buttons without Posponer, for the reminders it could not move within their day.
const NO_SNOOZE_CATEGORY_SUFFIX = "_no_snooze";

/**
 * What a reminder says: the name of the habit and, if it is quantitative, how it is going
 * that day (RF-24): "Llevas 1 de 2 L".
 */
export function reminderBody({ dayHabit }: UpcomingReminder): string | null {
  const { habit, version, value } = dayHabit;
  if (habit.type !== "quantitative") return null;
  const target = formatAmount(version.target ?? 0);
  return `Llevas ${formatAmount(value)} de ${target} ${version.unit ?? ""}`.trim();
}

// iOS only shows the buttons of a notification after pressing and holding it (RF-25). Limit
// habits have no reminders (RF-22), so only these two types need a hint.
const GESTURE_HINTS: Readonly<Record<Exclude<TrackedType, "limit">, string>> = {
  boolean: "Mantén pulsado para marcarlo o posponerlo",
  quantitative: "Mantén pulsado para sumar o posponerlo",
};
const NO_SNOOZE_GESTURE_HINTS: typeof GESTURE_HINTS = {
  boolean: "Mantén pulsado para marcarlo",
  quantitative: "Mantén pulsado para sumar",
};

/** The gesture hint is not being shown: nothing to explain and nothing to remember. */
export const NO_GESTURE_HINT: GestureHint = { startedOn: null, learned: true };

function withoutGestureHint(body: string | null): string | null {
  if (body === null) return null;
  const hints = [
    ...Object.values(GESTURE_HINTS),
    ...Object.values(NO_SNOOZE_GESTURE_HINTS),
  ];
  const text = body
    .split("\n")
    .filter((line) => !hints.includes(line))
    .join("\n");
  return text === "" ? null : text;
}

/**
 * The category of the reminders of a habit. A boolean habit is marked done; a quantitative
 * one adds its increment, which the button shows, so each one has a category of its own.
 */
export function categoryOf(habit: Habit): string {
  return habit.type === "boolean"
    ? BOOLEAN_CATEGORY
    : `${QUANTITATIVE_CATEGORY_PREFIX}${habit.id.replace(/[:-]/g, "_")}`;
}

const SNOOZE_BUTTON: NotificationButton = {
  id: BUTTONS.snooze,
  title: `Posponer ${SNOOZE_MINUTES / 60} h`,
};

/** Whether Posponer would take a reminder at `time` out of its day (RF-25). */
function cannotSnooze(time: LocalTime): boolean {
  return snoozedTime(time) === null;
}

function categoryAt(category: string, time: LocalTime): string {
  return cannotSnooze(time)
    ? `${category}${NO_SNOOZE_CATEGORY_SUFFIX}`
    : category;
}

/**
 * The buttons of the reminders of a habit, as it is that day (RF-25): with Posponer and, for
 * the last hour of the day, without it. Both are registered, because snoozing a reminder can
 * take it to that last hour while the app is closed.
 */
export function categoriesOfDay({
  habit,
  version,
}: DayHabit): readonly NotificationCategory[] {
  const increment = formatAmount(version.increment ?? 0);
  const main: NotificationButton =
    habit.type === "boolean"
      ? { id: BUTTONS.done, title: "Hecho" }
      : {
          id: BUTTONS.add,
          title: `+${increment} ${version.unit ?? ""}`.trim(),
        };
  const id = categoryOf(habit);
  return [
    { id, buttons: [main, SNOOZE_BUTTON] },
    { id: `${id}${NO_SNOOZE_CATEGORY_SUFFIX}`, buttons: [main] },
  ];
}

/** The notification of a reminder on a specific day. */
export function notificationOf(
  upcoming: UpcomingReminder,
  gestureHint: GestureHint = NO_GESTURE_HINT,
): PlannedNotification {
  const { reminder, date, dayHabit } = upcoming;
  const body = reminderBody(upcoming);
  const hints = cannotSnooze(reminder.time)
    ? NO_SNOOZE_GESTURE_HINTS
    : GESTURE_HINTS;
  const hint = showsGestureHint(gestureHint, date)
    ? hints[dayHabit.habit.type === "boolean" ? "boolean" : "quantitative"]
    : null;
  return {
    id: `${REMINDER_PREFIX}${reminder.id}.${date}`,
    at: { date, time: reminder.time },
    title: dayHabit.habit.name,
    body: hint === null ? body : body === null ? hint : `${body}\n${hint}`,
    habitId: dayHabit.habit.id,
    category: categoryAt(categoryOf(dayHabit.habit), reminder.time),
  };
}

// A digest names a few habits at most, each shortened if it is long, so that the list fits in
// the lines iOS shows (RF-37).
const DIGEST_NAMES = 3;
const DIGEST_NAME_LENGTH = 25;

function shortened(name: string): string {
  // By characters, not UTF-16 units, so that an emoji is never cut in half.
  const characters = [...name.trim()];
  if (characters.length <= DIGEST_NAME_LENGTH) return characters.join("");
  return `${characters
    .slice(0, DIGEST_NAME_LENGTH - 1)
    .join("")
    .trimEnd()}…`;
}

/** "y", or "e" before a word that starts with the sound "i", as Spanish asks ("Leer e Ir"). */
function andBefore(word: string): string {
  return /^h?[ií](?![aeouáéóú])/i.test(word) ? "e" : "y";
}

/** "A", "A y B", "A, B y C"; "A, B, C y 2 más" when there are more than fit. */
function listOf(names: readonly string[]): string {
  const shown = names.slice(0, DIGEST_NAMES).map(shortened);
  const rest = names.length - shown.length;
  const items = rest > 0 ? [...shown, `${rest} más`] : shown;
  if (items.length === 1) return items[0];
  const last = items[items.length - 1];
  return `${items.slice(0, -1).join(", ")} ${andBefore(last)} ${last}`;
}

/** The notification of a pending digest: how many habits are left, and which (RF-37). */
export function digestNotification(digest: PendingDigest): PlannedNotification {
  const { date, time, habits } = digest;
  const count = habits.length;
  return {
    id: `${DIGEST_PREFIX}${date}.${time}`,
    at: { date, time },
    title: count === 1 ? "Te queda 1 hábito" : `Te quedan ${count} hábitos`,
    body: listOf(habits.map((d) => d.habit.name)),
    habitId: null,
    category: null,
  };
}

/** A goal in a progress digest: its name and, if it has an amount, how it is going (RF-49). */
function goalProgress({ goal, version, value }: WeekGoal): string {
  const name = shortened(goal.name);
  if (goal.type !== "quantitative") return name;
  const target = formatAmount(version.target ?? 0);
  return `${name} ${formatAmount(value)} de ${target} ${version.unit ?? ""}`.trim();
}

/** The notification of a progress digest: how many goals are left, and how they go (RF-49). */
export function progressDigestNotification(
  digest: ProgressDigest,
): PlannedNotification {
  const { date, time, goals } = digest;
  const count = goals.length;
  const shown = goals.slice(0, DIGEST_NAMES).map(goalProgress).join(" · ");
  const rest = count - DIGEST_NAMES;
  return {
    id: `${PROGRESS_PREFIX}${date}.${time}`,
    at: { date, time },
    title: count === 1 ? "Te queda 1 objetivo" : `Te quedan ${count} objetivos`,
    body: rest > 0 ? `${shown} y ${rest} más` : shown,
    habitId: null,
    category: null,
  };
}

/**
 * A goal in a long-term goal digest (RF-63): one with an amount says how far it has got and how
 * far it is from its pace, "Leer 8 de 24 libros, 2 por detrás", or, if it is a limit one, what
 * it has consumed and how much beyond its share, "Ropa 340 de 500 €, 40 de más"; a yes-or-no one
 * says what is left, "Media maratón, quedan 5 días".
 */
function goalAttention(attention: GoalNeedingAttention): string {
  const { goal, value } = attention;
  const name = shortened(goal.name);
  if (attention.reason === "deadline") {
    return `${name}, ${formatDaysLeft(attention.daysLeft)}`;
  }
  const target = formatAmount(attention.target);
  const progress =
    `${formatAmount(value)} de ${target} ${goal.unit ?? ""}`.trim();
  const behind = goal.type === "limit" ? "de más" : "por detrás";
  return `${name} ${progress}, ${formatAmount(attention.amount)} ${behind}`;
}

/** The notification of a long-term goal digest: the goals that need attention (RF-63). */
export function longTermGoalDigestNotification(
  digest: LongTermGoalDigest,
): PlannedNotification {
  const { date, time, goals } = digest;
  const shown = goals.slice(0, DIGEST_NAMES).map(goalAttention).join(" · ");
  const rest = goals.length - DIGEST_NAMES;
  return {
    id: `${LONG_TERM_PREFIX}${date}.${time}`,
    at: { date, time },
    title: "Cómo van tus metas",
    body: rest > 0 ? `${shown} y ${rest} más` : shown,
    habitId: null,
    category: null,
  };
}

/** The notice that asks to open the app before the window runs out (RF-51). */
export function finalNoticeNotification(
  lastWarning: LocalDateTime,
  now: LocalDateTime,
): PlannedNotification {
  return {
    id: FINAL_NOTICE_ID,
    at: finalNoticeMoment(lastWarning, now),
    title: "Tus recordatorios se acaban",
    body: "Abre Hábitos para seguir recibiendo tus recordatorios",
    habitId: null,
    category: null,
  };
}

/**
 * The notification of a reminder snoozed until `at` (RF-25). Whoever snoozes it has just used
 * a button, so it no longer explains how to reach them.
 */
export function snoozedNotification(
  original: PlannedNotification,
  at: LocalDateTime,
): PlannedNotification {
  return {
    ...original,
    id: `${SNOOZE_PREFIX}${original.habitId}.${at.date}.${at.time}`,
    at,
    body: withoutGestureHint(original.body),
    category:
      original.category === null
        ? null
        : categoryAt(original.category, at.time),
  };
}
