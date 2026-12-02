// What the statistics are calculated from (RF-66 to RF-70): the habits, their versions and their
// entries, read from the local database when the screen opens, with no cache (ADR-0031). The
// periods are calculated from them on the device, so changing the period reads nothing.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { listEntries } from "@/data/entries-repository";
import { listHabitVersions, listHabits } from "@/data/habits-repository";
import { addDays, type LocalDate } from "@/domain/dates";
import {
  dueDays,
  periodStart,
  statisticsOf,
  type Period,
  type Statistics,
} from "@/domain/statistics";
import type { TrackedColor } from "@/domain/tracked";
import { today } from "@/shared/clock";
import { onSyncedChanges } from "@/sync/app-sync";

import { useDatabase } from "./database";

type HabitsData = Parameters<typeof dueDays>[0];

interface StatisticsScreen {
  /** The statistics of the period and the color chosen, or null while they are being read. */
  readonly statistics: Statistics | null;
  /** Whether there is any habit, archived ones included (RF-69). */
  readonly hasAnyHabit: boolean;
}

/** The statistics of the habits of `color` (or of all of them) in `period`. */
export function useStatistics(
  period: Period,
  color: TrackedColor | null,
): StatisticsScreen {
  const db = useDatabase();
  const [read, setRead] = useState<{
    data: HabitsData;
    today: LocalDate;
  } | null>(null);
  const lastRead = useRef(0);

  const load = useCallback(async () => {
    const reading = ++lastRead.current;
    const currentDay = today();
    const [habits, versions] = await Promise.all([
      listHabits(db),
      listHabitVersions(db),
    ]);
    // Nothing is due before the first habit starts, nor today.
    const first = habits.reduce<LocalDate>(
      (earliest, habit) =>
        habit.createdOn < earliest ? habit.createdOn : earliest,
      currentDay,
    );
    const entries = await listEntries(db, first, addDays(currentDay, -1));
    if (reading !== lastRead.current) return;
    setRead({ data: { habits, versions, entries }, today: currentDay });
  }, [db]);

  useEffect(() => void load(), [load]);
  // A synchronization may bring what was recorded on another device (RF-05).
  useEffect(() => onSyncedChanges(() => void load()), [load]);

  const days = useMemo(
    () =>
      read === null
        ? null
        : dueDays(read.data, periodStart(period, read.today), read.today),
    [read, period],
  );
  const statistics = useMemo(
    () => (days === null ? null : statisticsOf(days, color)),
    [days, color],
  );

  return {
    statistics,
    hasAnyHabit: read !== null && read.data.habits.length > 0,
  };
}
