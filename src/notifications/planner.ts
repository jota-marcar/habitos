// The reminder planner: decides which local notifications of iOS the device has to have, from
// the reminders that have to warn next (ADR-0005). The domain decides which ones;
// notification-content.ts says what each one says, and notification-sync.ts brings the device in
// line with the plan.

import type { Database } from "@/data/database";
import { listEntries } from "@/data/entries-repository";
import { listHabitVersions, listHabits } from "@/data/habits-repository";
import {
  listLongTermGoalEntries,
  listLongTermGoals,
} from "@/data/long-term-goals-repository";
import { listReminders } from "@/data/reminders-repository";
import {
  listWeeklyGoalEntries,
  listWeeklyGoalVersions,
  listWeeklyGoals,
} from "@/data/weekly-goals-repository";
import { localDate, localDateOf, type LocalDate } from "@/domain/dates";
import { scheduledHabitsForDay } from "@/domain/day";
import {
  DEFAULT_PENDING_DIGEST,
  upcomingPendingDigests,
  type PendingDigestSettings,
} from "@/domain/digests";
import { upcomingLongTermGoalDigests } from "@/domain/long-term-goal-digests";
import { upcomingProgressDigests } from "@/domain/progress-digests";
import {
  MAX_UPCOMING_REMINDERS,
  upcomingReminders,
  type GestureHint,
} from "@/domain/reminders";
import { localTimeOf, type LocalDateTime } from "@/domain/times";
import { weekOf } from "@/domain/weeks";

import type { NotificationCategory, PlannedNotification } from "./notifier";
import {
  NO_GESTURE_HINT,
  categoriesOfDay,
  digestNotification,
  finalNoticeNotification,
  longTermGoalDigestNotification,
  notificationOf,
  progressDigestNotification,
} from "./notification-content";

// Future days cannot be recorded (RF-20), so this only bounds a query that reaches today.
const LAST_DATE = localDate("9999-12-31");

/** The minute of `instant` in the device's local time. */
export function localDateTimeOf(instant: Date): LocalDateTime {
  return { date: localDateOf(instant), time: localTimeOf(instant) };
}

/** The instant at which a minute of a local day starts. */
export function instantOf({ date, time }: LocalDateTime): Date {
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

/**
 * The window of notifications (ADR-0005): the reminders and the digests together, soonest
 * first and as many as fit. At the same minute, reminders go first. When they fill it, there
 * are more to come than iOS can hold, so the last place goes to the final notice (RF-51).
 */
export function windowOf(
  reminders: readonly PlannedNotification[],
  digests: readonly PlannedNotification[],
  now: LocalDateTime,
): PlannedNotification[] {
  const moment = ({ at }: PlannedNotification) => `${at.date} ${at.time}`;
  const soonestFirst = (a: PlannedNotification, b: PlannedNotification) =>
    moment(a) < moment(b) ? -1 : moment(a) > moment(b) ? 1 : 0;

  // Array.prototype.sort is stable, so reminders stay before digests at the same minute.
  const sorted = [...reminders, ...digests].sort(soonestFirst);
  if (sorted.length < MAX_UPCOMING_REMINDERS) return sorted;

  const kept = sorted.slice(0, MAX_UPCOMING_REMINDERS - 1);
  const notice = finalNoticeNotification(kept[kept.length - 1].at, now);
  return [...kept, notice].sort(soonestFirst);
}

/** What the device has to have scheduled now. */
export interface ReminderPlan {
  /** The reminders and digests of the window, soonest first (ADR-0005, RF-37, RF-49, RF-63). */
  readonly notifications: readonly PlannedNotification[];
  /** The categories those reminders use. */
  readonly categories: readonly NotificationCategory[];
  readonly today: LocalDate;
  /** The habits still pending today: their snoozed reminders still have to warn (RF-24). */
  readonly pendingToday: ReadonlySet<string>;
  /** The day the gesture hint starts counting from, to remember it (RF-25). */
  readonly gestureHintStartedOn: LocalDate | null;
}

export async function planReminders(
  db: Database,
  now: LocalDateTime,
  gestureHint: GestureHint = NO_GESTURE_HINT,
  pendingDigest: PendingDigestSettings = DEFAULT_PENDING_DIGEST,
): Promise<ReminderPlan> {
  const [
    habits,
    versions,
    entries,
    reminders,
    goals,
    goalVersions,
    goalEntries,
    longTermGoals,
    longTermGoalEntries,
  ] = await Promise.all([
    listHabits(db),
    listHabitVersions(db),
    listEntries(db, now.date, LAST_DATE),
    listReminders(db),
    listWeeklyGoals(db),
    listWeeklyGoalVersions(db),
    // Future weeks cannot be recorded (RF-47), so the current one is all there is to read.
    listWeeklyGoalEntries(db, weekOf(now.date).start),
    listLongTermGoals(db),
    listLongTermGoalEntries(db),
  ]);
  const data = { habits, versions, entries, reminders };
  const upcoming = upcomingReminders(data, now);
  const digests = upcomingPendingDigests(data, now, pendingDigest);
  const progressDigests = upcomingProgressDigests(
    { goals, versions: goalVersions, entries: goalEntries },
    now,
  );
  const longTermGoalDigests = upcomingLongTermGoalDigests(
    { goals: longTermGoals, entries: longTermGoalEntries },
    now,
  );

  const categories = new Map<string, NotificationCategory>();
  for (const { dayHabit } of upcoming) {
    for (const category of categoriesOfDay(dayHabit)) {
      if (!categories.has(category.id)) categories.set(category.id, category);
    }
  }
  const pendingToday = scheduledHabitsForDay(
    { habits, versions, entries },
    now.date,
  )
    .filter((dayHabit) => !dayHabit.done)
    .map((dayHabit) => dayHabit.habit.id);

  // It starts counting with the first reminder, not on installing the app.
  const gestureHintStartedOn = gestureHint.learned
    ? gestureHint.startedOn
    : (gestureHint.startedOn ?? upcoming[0]?.date ?? null);
  const hint = { ...gestureHint, startedOn: gestureHintStartedOn };

  return {
    notifications: windowOf(
      upcoming.map((reminder) => notificationOf(reminder, hint)),
      [
        ...digests.map(digestNotification),
        ...progressDigests.map(progressDigestNotification),
        ...longTermGoalDigests.map(longTermGoalDigestNotification),
      ],
      now,
    ),
    categories: [...categories.values()],
    today: now.date,
    pendingToday: new Set(pendingToday),
    gestureHintStartedOn,
  };
}
