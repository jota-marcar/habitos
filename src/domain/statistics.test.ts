import { addDays, localDate } from "./dates";
import type { Entry } from "./entries";
import type { Habit, HabitConfig, HabitVersion } from "./habits";
import { EVERY_DAY } from "./schedule";
import {
  completionRate,
  completionRateByWeekday,
  dueDays,
  periodStart,
  roundedPercent,
  statisticsOf,
  type DueDay,
} from "./statistics";
import { scheduledDaysFrom } from "./testing/schedule";

// Thursday, 12 November 2026. Monday 2 November starts the week before.
const today = localDate("2026-11-12");

function habit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    name: id,
    type: "boolean",
    color: null,
    createdOn: localDate("2026-11-02"),
    archivedOn: null,
    recurring: true,
    ...overrides,
  };
}

function version(
  habitId: string,
  effectiveFrom = "2026-11-02",
  config: Partial<HabitConfig> = {},
): HabitVersion {
  return {
    scheduledDays: EVERY_DAY,
    target: null,
    unit: null,
    increment: null,
    ...config,
    id: `${habitId}@${effectiveFrom}`,
    habitId,
    effectiveFrom: localDate(effectiveFrom),
  };
}

function entry(habitId: string, date: string, value = 1): Entry {
  return { id: `${habitId}#${date}`, habitId, date: localDate(date), value };
}

/** The due days as "date:done" or "date:pending", to compare them at a glance. */
const shown = (days: readonly DueDay[]) =>
  days.map((d) => `${d.date}:${d.done ? "done" : "pending"}`);

describe("periodStart", () => {
  test("the last 30 and 90 days end yesterday (RF-68)", () => {
    expect(periodStart("last30", today)).toBe("2026-10-13");
    expect(periodStart("last90", today)).toBe("2026-08-14");
  });

  test("all of them have no start: each habit counts from its first day", () => {
    expect(periodStart("all", today)).toBeNull();
  });
});

describe("dueDays (RF-67)", () => {
  test("counts the finished days of a habit, never today, with whether it was done", () => {
    const days = dueDays(
      {
        habits: [habit("read", { createdOn: localDate("2026-11-09") })],
        versions: [version("read", "2026-11-09")],
        entries: [entry("read", "2026-11-09"), entry("read", "2026-11-12")],
      },
      null,
      today,
    );

    expect(shown(days)).toEqual([
      "2026-11-09:done",
      "2026-11-10:pending",
      "2026-11-11:pending",
    ]);
    expect(days.map((d) => d.weekday)).toEqual([0, 1, 2]);
  });

  test("starts at the start of the period, or at the first day of the habit if later", () => {
    const data = {
      habits: [habit("read")],
      versions: [version("read")],
      entries: [],
    };

    expect(dueDays(data, localDate("2026-11-10"), today)).toHaveLength(2);
    expect(dueDays(data, localDate("2026-10-01"), today)).toHaveLength(10);
  });

  test("a habit that has not started yet has no due days", () => {
    const days = dueDays(
      {
        habits: [habit("read", { createdOn: localDate("2026-11-20") })],
        versions: [version("read", "2026-11-20")],
        entries: [],
      },
      null,
      today,
    );

    expect(days).toEqual([]);
  });

  test("each day counts with the scheduled days in force then (RF-09)", () => {
    const days = dueDays(
      {
        habits: [habit("run")],
        // Mondays at first, and Wednesdays from the second week on.
        versions: [
          version("run", "2026-11-02", {
            scheduledDays: scheduledDaysFrom([0]),
          }),
          version("run", "2026-11-09", {
            scheduledDays: scheduledDaysFrom([2]),
          }),
        ],
        entries: [],
      },
      null,
      today,
    );

    expect(days.map((d) => d.date)).toEqual(["2026-11-02", "2026-11-11"]);
  });

  test("a day shown only because it has an entry does not count", () => {
    const days = dueDays(
      {
        habits: [habit("run")],
        versions: [
          version("run", "2026-11-02", {
            scheduledDays: scheduledDaysFrom([0]),
          }),
        ],
        entries: [entry("run", "2026-11-03"), entry("run", "2026-11-09")],
      },
      null,
      today,
    );

    expect(shown(days)).toEqual(["2026-11-02:pending", "2026-11-09:done"]);
  });

  test("a habit without a version in force has no due days", () => {
    const days = dueDays(
      { habits: [habit("read")], versions: [], entries: [] },
      null,
      today,
    );

    expect(days).toEqual([]);
  });

  test("an archived habit counts until it was archived, that day only with an entry (RF-10)", () => {
    const data = (entries: Entry[]) => ({
      habits: [habit("read", { archivedOn: localDate("2026-11-04") })],
      versions: [version("read")],
      entries,
    });

    expect(shown(dueDays(data([]), null, today))).toEqual([
      "2026-11-02:pending",
      "2026-11-03:pending",
    ]);
    expect(
      shown(dueDays(data([entry("read", "2026-11-04")]), null, today)),
    ).toEqual(["2026-11-02:pending", "2026-11-03:pending", "2026-11-04:done"]);
  });

  test("a habit archived today counts until yesterday", () => {
    const days = dueDays(
      {
        habits: [habit("read", { archivedOn: today })],
        versions: [version("read")],
        entries: [],
      },
      localDate("2026-11-10"),
      today,
    );

    expect(days.map((d) => d.date)).toEqual(["2026-11-10", "2026-11-11"]);
  });

  test("a one-off habit counts its only day, once it is over (RF-06)", () => {
    const data = (createdOn: string) => ({
      habits: [
        habit("shop", { createdOn: localDate(createdOn), recurring: false }),
      ],
      versions: [version("shop", createdOn)],
      entries: [entry("shop", createdOn)],
    });

    expect(shown(dueDays(data("2026-11-05"), null, today))).toEqual([
      "2026-11-05:done",
    ]);
    expect(dueDays(data("2026-11-12"), null, today)).toEqual([]);
  });

  test("a quantitative habit half done is not done", () => {
    const days = dueDays(
      {
        habits: [habit("water", { type: "quantitative" })],
        versions: [version("water", "2026-11-02", { target: 2, unit: "L" })],
        entries: [
          entry("water", "2026-11-02", 1),
          entry("water", "2026-11-03", 2),
        ],
      },
      localDate("2026-11-02"),
      localDate("2026-11-04"),
    );

    expect(shown(days)).toEqual(["2026-11-02:pending", "2026-11-03:done"]);
  });

  test("a limit habit is done without entries and not done once exceeded (RF-64)", () => {
    const days = dueDays(
      {
        habits: [habit("sweets", { type: "limit" })],
        versions: [version("sweets", "2026-11-02", { target: 3, unit: "u" })],
        entries: [
          entry("sweets", "2026-11-03", 3),
          entry("sweets", "2026-11-04", 4),
        ],
      },
      null,
      localDate("2026-11-05"),
    );

    expect(shown(days)).toEqual([
      "2026-11-02:done",
      "2026-11-03:done",
      "2026-11-04:pending",
    ]);
  });

  test("goes through the habits in their order, each with its own entries", () => {
    const days = dueDays(
      {
        habits: [habit("a"), habit("b")],
        versions: [version("a"), version("b")],
        entries: [entry("b", "2026-11-02")],
      },
      localDate("2026-11-02"),
      localDate("2026-11-03"),
    );

    expect(days.map((d) => `${d.habit.id}:${d.done}`)).toEqual([
      "a:false",
      "b:true",
    ]);
  });
});

/** Due days of `habit`, done or not, on consecutive days from Monday 2 November. */
function daysOf(target: Habit, done: readonly boolean[]): DueDay[] {
  return done.map((isDone, i) => {
    return {
      habit: target,
      date: addDays(localDate("2026-11-02"), i),
      weekday: (i % 7) as DueDay["weekday"],
      done: isDone,
    };
  });
}

const times = (count: number, done: boolean) =>
  Array.from({ length: count }, () => done);

describe("completionRate (RF-67)", () => {
  test("is the due days done over the due days", () => {
    expect(completionRate(daysOf(habit("a"), [true, false, true]))).toEqual({
      done: 2,
      due: 3,
    });
  });

  test("of several habits adds up their days, it is not the mean of their rates", () => {
    const days = [
      ...daysOf(habit("daily"), times(9, true)),
      ...daysOf(habit("once"), [false]),
    ];

    // The mean would be 45 %.
    expect(roundedPercent(completionRate(days))).toBe(90);
  });
});

describe("completionRateByWeekday (RF-70)", () => {
  test("is the rate of each day of the week, from Monday to Sunday", () => {
    const rates = completionRateByWeekday(
      daysOf(habit("a"), [true, false, ...times(6, false), true]),
    );

    expect(rates).toEqual([
      { done: 1, due: 2 },
      { done: 1, due: 2 },
      { done: 0, due: 1 },
      { done: 0, due: 1 },
      { done: 0, due: 1 },
      { done: 0, due: 1 },
      { done: 0, due: 1 },
    ]);
  });

  test("a day of the week with no due days has none", () => {
    expect(completionRateByWeekday([])[3]).toEqual({ done: 0, due: 0 });
  });
});

describe("roundedPercent (RF-67)", () => {
  test("is a whole percent", () => {
    expect(roundedPercent({ done: 96, due: 120 })).toBe(80);
    expect(roundedPercent({ done: 2, due: 3 })).toBe(67);
  });

  test("is only 100 if every day was done and only 0 if none was", () => {
    expect(roundedPercent({ done: 5, due: 5 })).toBe(100);
    expect(roundedPercent({ done: 0, due: 5 })).toBe(0);
    expect(roundedPercent({ done: 199, due: 200 })).toBe(99);
    expect(roundedPercent({ done: 1, due: 300 })).toBe(1);
  });

  test("is null if nothing was due", () => {
    expect(roundedPercent({ done: 0, due: 0 })).toBeNull();
  });
});

describe("statisticsOf (RF-69)", () => {
  const red = habit("red", { name: "Leer", color: "red" });
  const blue = habit("blue", { name: "Correr", color: "blue" });
  const plain = habit("plain", { name: "Meditar" });
  const days = [
    ...daysOf(red, [true, false]),
    ...daysOf(blue, [true, true, true, false]),
    ...daysOf(plain, [false, false]),
  ];

  test("of all the habits, with the colors of those that count in the order of the palette", () => {
    const statistics = statisticsOf(days, null);

    expect(statistics.color).toBeNull();
    expect(statistics.colors).toEqual(["red", "blue"]);
    expect(statistics.rate).toEqual({ done: 4, due: 8 });
  });

  test("lists the habits from the lowest rate to the highest", () => {
    const statistics = statisticsOf(days, null);

    expect(statistics.habits.map((h) => h.habit.name)).toEqual([
      "Meditar",
      "Leer",
      "Correr",
    ]);
    expect(statistics.habits[1]).toEqual({
      habit: red,
      rate: { done: 1, due: 2 },
      byWeekday: [
        { done: 1, due: 1 },
        { done: 0, due: 1 },
        ...times(5, false).map(() => ({ done: 0, due: 0 })),
      ],
    });
  });

  test("at the same percent shown, by name as the alphabetical order (RF-65)", () => {
    const same = [
      // 1 of 3 and 33 of 100 are both shown as 33 %.
      ...daysOf(habit("z", { name: "Zumba" }), [true, false, false]),
      ...daysOf(habit("a", { name: "árbol" }), [
        ...times(33, true),
        ...times(67, false),
      ]),
      ...daysOf(habit("b", { name: "Bici" }), [true, false, false]),
    ];

    expect(statisticsOf(same, null).habits.map((h) => h.habit.name)).toEqual([
      "árbol",
      "Bici",
      "Zumba",
    ]);
  });

  test("of a color, only its habits, with every color still to choose from", () => {
    const statistics = statisticsOf(days, "blue");

    expect(statistics.color).toBe("blue");
    expect(statistics.colors).toEqual(["red", "blue"]);
    expect(statistics.rate).toEqual({ done: 3, due: 4 });
    expect(statistics.habits.map((h) => h.habit.id)).toEqual(["blue"]);
  });

  test("a color with no habits that count goes back to all of them", () => {
    const statistics = statisticsOf(days, "green");

    expect(statistics.color).toBeNull();
    expect(statistics.rate).toEqual({ done: 4, due: 8 });
  });

  test("the one-off habits count in the rates, but they are not listed", () => {
    const shop = habit("shop", { color: "red", recurring: false });
    const statistics = statisticsOf([...days, ...daysOf(shop, [true])], "red");

    expect(statistics.rate).toEqual({ done: 2, due: 3 });
    expect(statistics.habits.map((h) => h.habit.id)).toEqual(["red"]);
  });

  test("with no due days, nothing counts", () => {
    expect(statisticsOf([], "red")).toEqual({
      color: null,
      colors: [],
      rate: { done: 0, due: 0 },
      habits: [],
    });
  });
});
