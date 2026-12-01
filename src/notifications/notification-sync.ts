// Brings the local notifications of iOS in line with the plan of the planner (ADR-0005), and only
// schedules or cancels what changed, so that frequent refreshes (one after every change) stay
// cheap.

import type { Notifier, PlannedNotification } from "./notifier";
import { SNOOZE_PREFIX, WINDOW_PREFIXES } from "./notification-content";
import { instantOf, type ReminderPlan } from "./planner";

/**
 * Two notifications are the same if they would warn at the same moment in the same way. The
 * moment includes the instant: iOS keeps a fixed delay, so after a change of time zone a
 * notification has to be scheduled again to keep warning at its local time.
 */
export function signatureOf(
  notification: PlannedNotification,
  instant: Date = instantOf(notification.at),
): string {
  const { at, title, body, category } = notification;
  return JSON.stringify([
    instant.getTime(),
    at.date,
    at.time,
    title,
    body,
    category,
  ]);
}

/** The habit and day of a snoozed notification, from its identifier. */
function snoozedHabitAndDay(id: string): { habitId: string; date: string } {
  const [, habitId, date] = id.split(".");
  return { habitId, date };
}

/**
 * Brings the device in line with the plan:
 * - Registers the categories that are new or have changed. `knownCategories` remembers those
 *   already registered, by identifier, across calls.
 * - Cancels the snoozed reminders of habits no longer pending, and those of other days.
 * - Cancels the reminders and digests that have left the window, and schedules those that are
 *   missing or have changed. A changed one is replaced without cancelling it first: iOS may
 *   suspend the app halfway through, and it must not be left without its reminders.
 *
 * A step that fails does not stop the others: iOS rejects a moment that has just passed, and
 * that must not cost the reminders after it. The first failure is thrown at the end, and the
 * next refresh tries again.
 */
export async function syncNotifications(
  notifier: Notifier,
  plan: ReminderPlan,
  knownCategories: Map<string, string> = new Map(),
): Promise<void> {
  const failures: unknown[] = [];
  const attempt = async (step: () => Promise<void>) => {
    try {
      await step();
    } catch (error) {
      failures.push(error);
    }
  };

  for (const category of plan.categories) {
    const signature = JSON.stringify(category.buttons);
    if (knownCategories.get(category.id) !== signature) {
      await attempt(async () => {
        await notifier.setCategory(category);
        knownCategories.set(category.id, signature);
      });
    }
  }

  const scheduled = await notifier.scheduled();

  for (const { id } of scheduled) {
    if (!id.startsWith(SNOOZE_PREFIX)) continue;
    const { habitId, date } = snoozedHabitAndDay(id);
    if (date !== plan.today || !plan.pendingToday.has(habitId)) {
      await attempt(() => notifier.cancel(id));
    }
  }

  const wanted = new Map(plan.notifications.map((n) => [n.id, signatureOf(n)]));
  const kept = new Set<string>();
  for (const notification of scheduled) {
    const { id } = notification;
    if (!WINDOW_PREFIXES.some((prefix) => id.startsWith(prefix))) continue;
    if (wanted.get(id) === notification.signature) {
      kept.add(id);
    } else if (!wanted.has(id)) {
      await attempt(() => notifier.cancel(id));
    }
  }
  for (const notification of plan.notifications) {
    if (!kept.has(notification.id)) {
      await attempt(() =>
        notifier.schedule(notification, signatureOf(notification)),
      );
    }
  }

  if (failures.length > 0) throw failures[0];
}

/**
 * Runs `task` one call at a time. Calls made while one is waiting to start share it, so a
 * burst of changes (several quick taps) refreshes the reminders once more, not once per tap.
 */
export function serialized(task: () => Promise<void>): () => Promise<void> {
  let tail: Promise<void> = Promise.resolve();
  let waiting: Promise<void> | null = null;

  return () => {
    if (waiting !== null) return waiting;
    const next = tail.then(() => {
      waiting = null;
      return task();
    });
    waiting = next;
    tail = next.catch(() => undefined);
    return next;
  };
}
