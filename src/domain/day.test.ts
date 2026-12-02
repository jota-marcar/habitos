import {
  availableOf,
  habitsForDay,
  isDone,
  isTrackedDone,
  isOverLimit,
  nextStartAfter,
  progressOf,
  scheduledHabitsForDay,
} from "./day";
import { localDate } from "./dates";
import type { Entry } from "./entries";
import type { Habit, HabitConfig, HabitVersion } from "./habits";
import { EVERY_DAY } from "./schedule";
import { scheduledDaysFrom } from "./testing/schedule";

// 2026-10-26 is a Monday.
const monday = localDate("2026-10-26");
const tuesday = localDate("2026-10-27");
const wednesday = localDate("2026-10-28");

const booleanConfig: HabitConfig = {
  scheduledDays: EVERY_DAY,
  target: null,
  unit: null,
  increment: null,
};
const waterConfig: HabitConfig = {
  scheduledDays: EVERY_DAY,
  target: 2,
  unit: "L",
  increment: 0.25,
};

function habit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    name: id,
    type: "boolean",
    color: null,
    createdOn: localDate("2026-10-01"),
    archivedOn: null,
    recurring: true,
    ...overrides,
  };
}

function version(
  habitId: string,
  effectiveFrom: string,
  config: Partial<HabitConfig> = {},
): HabitVersion {
  return {
    ...booleanConfig,
    ...config,
    id: `${habitId}@${effectiveFrom}`,
    habitId,
    effectiveFrom: localDate(effectiveFrom),
  };
}

function entry(habitId: string, date: string, value: number): Entry {
  return {
    id: `${habitId}#${date}`,
    habitId,
    date: localDate(date),
    value,
  };
}

function idsFor(
  data: Parameters<typeof habitsForDay>[0],
  date: Parameters<typeof habitsForDay>[1],
) {
  return habitsForDay(data, date, date).map((dayHabit) => dayHabit.habit.id);
}

describe("isDone", () => {
  const booleanVersion = version("meditate", "2026-10-01");
  const waterVersion = version("water", "2026-10-01", waterConfig);

  test("a boolean habit is done when it is marked", () => {
    expect(isDone("boolean", booleanVersion, 0)).toBe(false);
    expect(isDone("boolean", booleanVersion, 1)).toBe(true);
  });

  test("a quantitative habit is done when it reaches the target (RF-16)", () => {
    expect(isDone("quantitative", waterVersion, 0)).toBe(false);
    expect(isDone("quantitative", waterVersion, 1.75)).toBe(false);
    expect(isDone("quantitative", waterVersion, 2)).toBe(true);
    expect(isDone("quantitative", waterVersion, 2.5)).toBe(true);
  });

  test("a quantitative habit with no target is never done", () => {
    expect(isDone("quantitative", booleanVersion, 100)).toBe(false);
  });
});

describe("progressOf", () => {
  const booleanVersion = version("meditate", "2026-10-01");
  const waterVersion = version("water", "2026-10-01", waterConfig);

  test("a boolean habit is either not done or done (RF-13)", () => {
    expect(progressOf("boolean", booleanVersion, 0)).toBe(0);
    expect(progressOf("boolean", booleanVersion, 1)).toBe(1);
  });

  test("a quantitative habit goes up with the amount (RF-13)", () => {
    expect(progressOf("quantitative", waterVersion, 0)).toBe(0);
    expect(progressOf("quantitative", waterVersion, 0.5)).toBe(0.25);
    expect(progressOf("quantitative", waterVersion, 2)).toBe(1);
  });

  test("a quantitative habit stays full past the target (RF-16)", () => {
    expect(progressOf("quantitative", waterVersion, 3)).toBe(1);
  });

  test("a quantitative habit with no target has no progress", () => {
    expect(progressOf("quantitative", booleanVersion, 5)).toBe(0);
  });
});

describe("limit habits (RF-64)", () => {
  const sweets = version("sweets", "2026-10-01", {
    target: 3,
    unit: "dulces",
    increment: 1,
  });

  test("what is available is the target minus what was consumed, negative past it", () => {
    expect(availableOf(sweets, 0)).toBe(3);
    expect(availableOf(sweets, 2)).toBe(1);
    expect(availableOf(sweets, 4)).toBe(-1);
    expect(availableOf(version("x", "2026-10-01", { target: 0.3 }), 0.1)).toBe(
      0.2,
    );
  });

  test("without a target, anything consumed exceeds it", () => {
    expect(availableOf(version("x", "2026-10-01"), 1)).toBe(-1);
  });

  test("only consuming more than the target exceeds it", () => {
    expect(isOverLimit(sweets, 3)).toBe(false);
    expect(isOverLimit(sweets, 3.5)).toBe(true);
  });

  test("is pending until what it is measured by is over, even with nothing available or exceeded", () => {
    for (const value of [0, 3, 4]) {
      expect(isTrackedDone("limit", sweets, value, false)).toBe(false);
    }
  });

  test("once over, it is done if the target was not exceeded, also when reached exactly", () => {
    expect(isTrackedDone("limit", sweets, 0, true)).toBe(true);
    expect(isTrackedDone("limit", sweets, 3, true)).toBe(true);
    expect(isTrackedDone("limit", sweets, 4, true)).toBe(false);
  });

  test("the other types do not depend on whether it is over", () => {
    expect(isTrackedDone("boolean", sweets, 1, false)).toBe(true);
    expect(isTrackedDone("quantitative", sweets, 2, true)).toBe(false);
  });

  test("its progress starts full and empties with what is consumed (RF-13)", () => {
    expect(progressOf("limit", sweets, 0)).toBe(1);
    expect(progressOf("limit", sweets, 1.5)).toBe(0.5);
    expect(progressOf("limit", sweets, 3)).toBe(0);
    expect(progressOf("limit", sweets, 5)).toBe(0);
    expect(progressOf("limit", version("x", "2026-10-01"), 1)).toBe(0);
  });

  describe("in the day", () => {
    const data = {
      habits: [habit("sweets", { type: "limit" }), habit("meditate")],
      versions: [sweets, version("meditate", "2026-10-01")],
      entries: [
        entry("sweets", "2026-10-26", 2),
        entry("sweets", "2026-10-27", 1),
      ],
    };

    test("is done on a past day within its target and pending today", () => {
      expect(
        habitsForDay(data, monday, tuesday).find(
          (d) => d.habit.id === "sweets",
        ),
      ).toMatchObject({ value: 2, done: true });
      expect(
        habitsForDay(data, tuesday, tuesday).find(
          (d) => d.habit.id === "sweets",
        ),
      ).toMatchObject({ value: 1, done: false });
    });

    test("reminders and digests leave it out (RF-22, RF-37)", () => {
      expect(
        scheduledHabitsForDay(data, tuesday).map((d) => d.habit.id),
      ).toEqual(["meditate"]);
    });
  });
});

describe("nextStartAfter", () => {
  const starting = (id: string, createdOn: string): Habit => ({
    id,
    name: id,
    type: "boolean",
    color: null,
    createdOn: localDate(createdOn),
    archivedOn: null,
    recurring: true,
  });
  const date = localDate("2026-11-10");

  test("is the soonest start after the day, whatever the order", () => {
    const habits = [
      starting("late", "2026-12-20"),
      starting("started", "2026-11-01"),
      starting("soon", "2026-11-25"),
      starting("later", "2026-12-01"),
    ];

    expect(nextStartAfter(habits, date)).toBe("2026-11-25");
  });

  test("a habit that starts that very day is not still to start", () => {
    expect(nextStartAfter([starting("today", date)], date)).toBeNull();
  });

  test("is null without habits to start", () => {
    expect(nextStartAfter([], date)).toBeNull();
  });
});

describe("habitsForDay", () => {
  test("lists the habits due that day with their state (RF-12, RF-13)", () => {
    const meditate = habit("meditate");
    const water = habit("water", { type: "quantitative" });
    const meditateVersion = version("meditate", "2026-10-01");
    const waterVersion = version("water", "2026-10-01", waterConfig);

    const data = {
      habits: [meditate, water],
      versions: [meditateVersion, waterVersion],
      entries: [
        entry("meditate", "2026-10-28", 1),
        entry("water", "2026-10-28", 1.25),
        // Entries of other days do not count.
        entry("water", "2026-10-27", 2),
      ],
    };

    expect(habitsForDay(data, wednesday, wednesday)).toEqual([
      { habit: meditate, version: meditateVersion, value: 1, done: true },
      { habit: water, version: waterVersion, value: 1.25, done: false },
    ]);
  });

  test("a habit with no entry is pending with a value of 0", () => {
    const data = {
      habits: [habit("meditate")],
      versions: [version("meditate", "2026-10-01")],
      entries: [],
    };
    expect(habitsForDay(data, wednesday, wednesday)).toMatchObject([
      { value: 0, done: false },
    ]);
  });

  test("keeps the order of the habits it receives", () => {
    const data = {
      habits: [habit("c"), habit("a"), habit("b")],
      versions: [
        version("a", "2026-10-01"),
        version("b", "2026-10-01"),
        version("c", "2026-10-01"),
      ],
      entries: [],
    };
    expect(idsFor(data, wednesday)).toEqual(["c", "a", "b"]);
  });

  test("only shows a habit on its scheduled days", () => {
    const data = {
      habits: [habit("gym")],
      versions: [
        version("gym", "2026-10-01", {
          scheduledDays: scheduledDaysFrom([0, 2]),
        }),
      ],
      entries: [],
    };
    expect(idsFor(data, monday)).toEqual(["gym"]);
    expect(idsFor(data, tuesday)).toEqual([]);
    expect(idsFor(data, wednesday)).toEqual(["gym"]);
  });

  test("a habit never appears before the day it was created (RF-17)", () => {
    const data = {
      habits: [habit("meditate", { createdOn: tuesday })],
      versions: [version("meditate", "2026-10-27")],
      entries: [],
    };
    expect(idsFor(data, monday)).toEqual([]);
    expect(idsFor(data, tuesday)).toEqual(["meditate"]);
    expect(idsFor(data, wednesday)).toEqual(["meditate"]);
  });

  test("future days show the habits that will be due (RF-20)", () => {
    const data = {
      habits: [habit("meditate")],
      versions: [version("meditate", "2026-10-01")],
      entries: [],
    };
    expect(idsFor(data, localDate("2027-03-15"))).toEqual(["meditate"]);
  });

  describe("configuration changes (RF-09)", () => {
    const water = habit("water", { type: "quantitative" });
    const data = {
      habits: [water],
      versions: [
        version("water", "2026-10-01", waterConfig),
        // From Tuesday: a higher target, and no longer due on Wednesdays.
        version("water", "2026-10-27", {
          ...waterConfig,
          target: 3,
          scheduledDays: scheduledDaysFrom([0, 1]),
        }),
      ],
      entries: [
        entry("water", "2026-10-26", 2),
        entry("water", "2026-10-27", 2),
      ],
    };

    test("past days keep the target they had then", () => {
      expect(habitsForDay(data, monday, monday)).toMatchObject([
        { value: 2, done: true, version: { target: 2 } },
      ]);
    });

    test("the new target applies from the day of the change", () => {
      expect(habitsForDay(data, tuesday, tuesday)).toMatchObject([
        { value: 2, done: false, version: { target: 3 } },
      ]);
    });

    test("the new scheduled days apply from the day of the change", () => {
      expect(idsFor(data, wednesday)).toEqual([]);
      // The previous Wednesday was still under the first version.
      expect(idsFor(data, localDate("2026-10-21"))).toEqual(["water"]);
    });

    test("a day with an entry keeps the habit, although it is no longer scheduled", () => {
      const withEntry = {
        ...data,
        entries: [entry("water", "2026-10-28", 1)],
      };

      expect(habitsForDay(withEntry, wednesday, wednesday)).toMatchObject([
        { value: 1, done: false, version: { target: 3 } },
      ]);
    });

    test("it stays after bringing the entry back to 0, so it can be recorded again", () => {
      const unmarked = {
        ...data,
        entries: [entry("water", "2026-10-28", 0)],
      };

      expect(habitsForDay(unmarked, wednesday, wednesday)).toMatchObject([
        { value: 0, done: false },
      ]);
    });

    test("scheduledHabitsForDay leaves it out: it no longer warns that day", () => {
      const withEntry = {
        ...data,
        entries: [entry("water", "2026-10-28", 1)],
      };

      expect(scheduledHabitsForDay(withEntry, wednesday)).toEqual([]);
      expect(
        scheduledHabitsForDay(withEntry, tuesday).map((d) => d.habit.id),
      ).toEqual(["water"]);
    });
  });

  describe("archived habits (RF-10)", () => {
    const archived = habit("meditate", { archivedOn: tuesday });
    const versions = [version("meditate", "2026-10-01")];

    test("still appears on the days before it was archived", () => {
      const data = { habits: [archived], versions, entries: [] };
      expect(idsFor(data, monday)).toEqual(["meditate"]);
    });

    test("does not appear after the day it was archived, even with an entry", () => {
      const entries = [entry("meditate", "2026-10-28", 1)];
      const data = { habits: [archived], versions, entries };
      expect(idsFor(data, wednesday)).toEqual([]);
    });

    test("does not appear on the day it was archived if nothing was recorded", () => {
      const data = { habits: [archived], versions, entries: [] };
      expect(idsFor(data, tuesday)).toEqual([]);
    });

    test("stays on the day it was archived after unmarking it, to mark it again", () => {
      const entries = [entry("meditate", "2026-10-27", 0)];
      const data = { habits: [archived], versions, entries };
      expect(habitsForDay(data, tuesday, tuesday)).toMatchObject([
        { value: 0, done: false },
      ]);
    });

    test("appears on the day it was archived if something was recorded", () => {
      const entries = [entry("meditate", "2026-10-27", 1)];
      const data = { habits: [archived], versions, entries };
      expect(habitsForDay(data, tuesday, tuesday)).toMatchObject([
        { value: 1, done: true },
      ]);
    });
  });

  describe("one-off habits (RF-06)", () => {
    // Due on the Tuesday it was created, the only day it has.
    const shopping = habit("shopping", {
      createdOn: tuesday,
      recurring: false,
    });
    const versions = [
      version("shopping", "2026-10-27", {
        scheduledDays: scheduledDaysFrom([1]),
      }),
    ];

    test("appears on its day only", () => {
      const data = { habits: [shopping], versions, entries: [] };
      expect(idsFor(data, monday)).toEqual([]);
      expect(idsFor(data, tuesday)).toEqual(["shopping"]);
      expect(idsFor(data, localDate("2026-11-03"))).toEqual([]);
    });

    test("stays on its day as not done if it was not done", () => {
      const data = { habits: [shopping], versions, entries: [] };
      expect(habitsForDay(data, tuesday, wednesday)).toMatchObject([
        { value: 0, done: false },
      ]);
    });

    test("does not appear after its day, even with an entry", () => {
      const entries = [entry("shopping", "2026-11-03", 1)];
      const data = { habits: [shopping], versions, entries };
      expect(idsFor(data, localDate("2026-11-03"))).toEqual([]);
    });

    test("only warns on its day", () => {
      const data = { habits: [shopping], versions, entries: [] };
      expect(scheduledHabitsForDay(data, tuesday)).toHaveLength(1);
      expect(scheduledHabitsForDay(data, localDate("2026-11-03"))).toEqual([]);
    });
  });

  test("skips a habit that has no version in force that day", () => {
    const data = {
      habits: [habit("meditate"), habit("orphan")],
      versions: [
        version("meditate", "2026-10-01"),
        // Its only version starts after the day being viewed.
        version("orphan", "2026-11-15"),
      ],
      entries: [],
    };
    expect(idsFor(data, wednesday)).toEqual(["meditate"]);
  });

  test("skips a habit with no versions at all", () => {
    const data = { habits: [habit("meditate")], versions: [], entries: [] };
    expect(idsFor(data, wednesday)).toEqual([]);
  });
});
