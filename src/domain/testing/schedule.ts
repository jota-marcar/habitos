// Shared helpers for the tests: the app builds the mask one day at a time, from the form.

import type { Weekday } from "../dates";
import { NO_DAYS, type ScheduledDays } from "../schedule";

/** The mask with the given weekdays. */
export function scheduledDaysFrom(weekdays: readonly Weekday[]): ScheduledDays {
  return weekdays.reduce((mask, weekday) => mask | (1 << weekday), NO_DAYS);
}
