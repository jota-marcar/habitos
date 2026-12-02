import { localDate } from "./dates";
import type { DayHabit } from "./day";
import type { Labeled } from "./list-order";
import {
  groupGoals,
  keepGroups,
  keepOrder,
  settleGroups,
  settleGoals,
  sortByReminders,
  sortDayHabits,
} from "./order";
import type { Reminder } from "./reminders";
import { EVERY_DAY } from "./schedule";
import { localTime } from "./times";
import type { WeekGoal } from "./weekly-goals";

function reminder(habitId: string, time: string): Reminder {
  return { id: `${habitId}-${time}`, habitId, time: localTime(time) };
}

const byId = (id: string) => id;

describe("sortByReminders without the current time (another day)", () => {
  test("sorts the habits by the time of their earliest reminder (RF-12)", () => {
    const reminders = [
      reminder("read", "22:00"),
      reminder("water", "12:00"),
      reminder("read", "07:30"),
      reminder("walk", "09:00"),
      reminder("walk", "23:00"),
    ];

    expect(
      sortByReminders(["walk", "water", "read"], byId, reminders, null),
    ).toEqual(["read", "walk", "water"]);
  });

  test("puts the habits without reminders last, even after 23:59", () => {
    const reminders = [reminder("late", "23:59")];

    expect(sortByReminders(["none", "late"], byId, reminders, null)).toEqual([
      "late",
      "none",
    ]);
  });

  test("keeps the given order on ties, with and without reminders", () => {
    const reminders = [reminder("b", "08:00"), reminder("a", "08:00")];

    expect(
      sortByReminders(["x", "a", "y", "b"], byId, reminders, null),
    ).toEqual(["a", "b", "x", "y"]);
  });

  test("does not change the given list", () => {
    const items = ["b", "a"];
    sortByReminders(items, byId, [reminder("a", "08:00")], null);

    expect(items).toEqual(["b", "a"]);
  });

  test("works with any item through the habit id", () => {
    const items = [{ habitId: "b" }, { habitId: "a" }];

    expect(
      sortByReminders(
        items,
        (item) => item.habitId,
        [reminder("a", "08:00")],
        null,
      ),
    ).toEqual([{ habitId: "a" }, { habitId: "b" }]);
  });
});

describe("sortByReminders at the current time (today)", () => {
  // The example of the discussion: at 10:30, nothing done yet.
  const reminders = [
    reminder("meditate", "07:00"),
    reminder("water", "09:00"),
    reminder("water", "13:00"),
    reminder("water", "18:00"),
    reminder("read", "11:00"),
    reminder("walk", "17:00"),
  ];
  const habits = ["meditate", "water", "read", "walk", "stretch"];

  test("puts the overdue habits first, then the others by their next reminder (RF-12)", () => {
    expect(
      sortByReminders(habits, byId, reminders, localTime("10:30")),
    ).toEqual(["meditate", "read", "water", "walk", "stretch"]);
  });

  test("a habit with several reminders moves on to the next one when one goes off", () => {
    expect(
      sortByReminders(habits, byId, reminders, localTime("13:30")),
    ).toEqual(["meditate", "read", "walk", "water", "stretch"]);
  });

  test("a habit is overdue only when all its reminders have gone off", () => {
    expect(
      sortByReminders(habits, byId, reminders, localTime("18:30")),
    ).toEqual(["meditate", "read", "walk", "water", "stretch"]);
  });

  test("sorts the overdue habits by their last reminder", () => {
    const late = [
      reminder("a", "07:00"),
      reminder("a", "15:00"),
      reminder("b", "12:00"),
    ];

    expect(sortByReminders(["a", "b"], byId, late, localTime("20:00"))).toEqual(
      ["b", "a"],
    );
  });

  test("a reminder at the current time has already gone off", () => {
    const at = [reminder("now", "10:30"), reminder("later", "10:31")];

    expect(
      sortByReminders(["later", "now"], byId, at, localTime("10:30")),
    ).toEqual(["now", "later"]);
  });

  test("before every reminder it is like another day", () => {
    expect(
      sortByReminders(habits, byId, reminders, localTime("06:00")),
    ).toEqual(sortByReminders(habits, byId, reminders, null));
  });
});

function dayHabit(
  id: string,
  done: boolean,
  label: Partial<Labeled> = {},
): DayHabit {
  return {
    habit: {
      id,
      name: id,
      type: "boolean",
      color: null,
      ...label,
      createdOn: localDate("2026-11-01"),
      archivedOn: null,
      recurring: true,
    },
    version: {
      id: `${id}-v1`,
      habitId: id,
      effectiveFrom: localDate("2026-11-01"),
      scheduledDays: EVERY_DAY,
      target: null,
      unit: null,
      increment: null,
    },
    value: done ? 1 : 0,
    done,
  };
}

const ids = (dayHabits: readonly DayHabit[]) =>
  dayHabits.map((d) => d.habit.id);

const groupIds = (groups: {
  pending: readonly DayHabit[];
  done: readonly DayHabit[];
}) => ({ pending: ids(groups.pending), done: ids(groups.done) });

describe("sortDayHabits", () => {
  test("splits the pending habits from the done ones (RF-12)", () => {
    const dayHabits = [
      dayHabit("read", true),
      dayHabit("walk", false),
      dayHabit("water", true),
      dayHabit("meditate", false),
    ];

    expect(groupIds(sortDayHabits(dayHabits, [], null, "usual"))).toEqual({
      pending: ["walk", "meditate"],
      done: ["read", "water"],
    });
  });

  test("sorts each group by the first reminder, without reminders last", () => {
    const dayHabits = [
      dayHabit("none", false),
      dayHabit("late", false),
      dayHabit("early", false),
      dayHabit("done-late", true),
      dayHabit("done-none", true),
      dayHabit("done-early", true),
    ];
    const reminders = [
      reminder("late", "21:00"),
      reminder("early", "07:00"),
      reminder("done-late", "22:00"),
      reminder("done-early", "06:00"),
    ];

    expect(
      groupIds(sortDayHabits(dayHabits, reminders, null, "usual")),
    ).toEqual({
      pending: ["early", "late", "none"],
      done: ["done-early", "done-late", "done-none"],
    });
  });

  test("sorts each group by color, with the reminders for the ties (RF-65)", () => {
    const dayHabits = [
      dayHabit("late-red", false, { color: "red" }),
      dayHabit("blue", false, { color: "blue" }),
      dayHabit("early-red", false, { color: "red" }),
      dayHabit("none", true),
      dayHabit("done-teal", true, { color: "teal" }),
    ];
    const reminders = [
      reminder("late-red", "21:00"),
      reminder("early-red", "07:00"),
      reminder("blue", "06:00"),
    ];

    expect(
      groupIds(sortDayHabits(dayHabits, reminders, null, "color")),
    ).toEqual({
      pending: ["early-red", "late-red", "blue"],
      done: ["done-teal", "none"],
    });
  });

  test("sorts each group by name (RF-65)", () => {
    const dayHabits = [
      dayHabit("c", false, { name: "Correr" }),
      dayHabit("a", false, { name: "Agua" }),
      dayHabit("l", true, { name: "Leer" }),
      dayHabit("b", true, { name: "Bici" }),
    ];

    expect(groupIds(sortDayHabits(dayHabits, [], null, "name"))).toEqual({
      pending: ["a", "c"],
      done: ["b", "l"],
    });
  });

  test("on the current day, each group puts the overdue habits first (RF-12)", () => {
    const dayHabits = [
      dayHabit("next", false),
      dayHabit("overdue", false),
      dayHabit("done-next", true),
      dayHabit("done-overdue", true),
    ];
    const reminders = [
      reminder("next", "12:00"),
      reminder("overdue", "08:00"),
      reminder("done-next", "12:00"),
      reminder("done-overdue", "08:00"),
    ];

    expect(
      groupIds(
        sortDayHabits(dayHabits, reminders, localTime("10:00"), "usual"),
      ),
    ).toEqual({
      pending: ["overdue", "next"],
      done: ["done-overdue", "done-next"],
    });
  });
});

describe("keepOrder", () => {
  test("puts the items in the given order of habits (RF-12)", () => {
    expect(keepOrder(["a", "b", "c"], byId, ["c", "a", "b"])).toEqual([
      "c",
      "a",
      "b",
    ]);
  });

  test("puts the habits that were not in the order at the end, as they come", () => {
    expect(keepOrder(["new2", "a", "new1", "b"], byId, ["b", "a"])).toEqual([
      "b",
      "a",
      "new2",
      "new1",
    ]);
  });

  test("ignores the habits of the order that are no longer there", () => {
    expect(keepOrder(["a"], byId, ["gone", "a"])).toEqual(["a"]);
  });

  test("does not change the given list", () => {
    const items = ["b", "a"];
    keepOrder(items, byId, ["a", "b"]);

    expect(items).toEqual(["b", "a"]);
  });
});

describe("keepGroups", () => {
  test("keeps each habit in its group and order, whatever it is now (RF-12)", () => {
    const groups = { pending: ["b", "a"], done: ["d", "c"] };

    expect(keepGroups(["a", "b", "c", "d"], byId, groups)).toEqual({
      pending: ["b", "a"],
      done: ["d", "c"],
    });
  });

  test("puts the new habits at the end of the pending ones", () => {
    const groups = { pending: ["a"], done: ["b"] };

    expect(keepGroups(["new", "b", "a"], byId, groups)).toEqual({
      pending: ["a", "new"],
      done: ["b"],
    });
  });

  test("leaves out the habits that are no longer there", () => {
    const groups = { pending: ["a", "gone"], done: ["also-gone"] };

    expect(keepGroups(["a"], byId, groups)).toEqual({
      pending: ["a"],
      done: [],
    });
  });
});

describe("the goals of a week (RF-46)", () => {
  const monday = localDate("2026-11-09");

  function weekGoal(
    id: string,
    done: boolean,
    label: Partial<Labeled> = {},
  ): WeekGoal {
    return {
      goal: {
        id,
        name: id,
        type: "boolean",
        color: null,
        ...label,
        recurring: true,
        firstWeek: monday,
        archivedWeek: null,
      },
      version: {
        id: `${id}-v1`,
        weeklyGoalId: id,
        effectiveFrom: monday,
        target: null,
        unit: null,
        increment: null,
      },
      value: done ? 1 : 0,
      done,
    };
  }

  test("groups them into pending and achieved, keeping their order", () => {
    const groups = groupGoals(
      [
        weekGoal("a", true),
        weekGoal("b", false),
        weekGoal("c", true),
        weekGoal("d", false),
      ],
      "usual",
    );

    expect(groups.pending.map((g) => g.goal.id)).toEqual(["b", "d"]);
    expect(groups.done.map((g) => g.goal.id)).toEqual(["a", "c"]);
  });

  test("settling moves each goal to its group, in the place of its order", () => {
    const settled = settleGoals(
      [
        weekGoal("a", true),
        weekGoal("b", false),
        weekGoal("c", true),
        weekGoal("d", false),
      ],
      { pending: ["a", "b"], done: ["c", "d"] },
      "usual",
    );

    expect(settled).toEqual({ pending: ["b", "d"], done: ["a", "c"] });
  });

  test("sorts each group by color or by name (RF-65)", () => {
    const goals = [
      weekGoal("a", false, { name: "Correr", color: "blue" }),
      weekGoal("b", true, { name: "Agua" }),
      weekGoal("c", false, { name: "Leer", color: "red" }),
      weekGoal("d", true, { name: "Bici", color: "teal" }),
    ];
    const idsOf = (groups: ReturnType<typeof groupGoals<WeekGoal>>) => ({
      pending: groups.pending.map((g) => g.goal.id),
      done: groups.done.map((g) => g.goal.id),
    });

    expect(idsOf(groupGoals(goals, "color"))).toEqual({
      pending: ["c", "a"],
      done: ["d", "b"],
    });
    expect(idsOf(groupGoals(goals, "name"))).toEqual({
      pending: ["a", "c"],
      done: ["b", "d"],
    });
  });

  test("settling puts the goal where the chosen order puts it (RF-65)", () => {
    const goals = [
      weekGoal("a", true, { name: "Correr" }),
      weekGoal("b", true, { name: "Agua" }),
      weekGoal("c", true, { name: "Leer" }),
    ];

    expect(
      settleGoals(goals, { pending: ["c"], done: ["b", "a"] }, "name"),
    ).toEqual({ pending: [], done: ["b", "a", "c"] });
  });

  test("settling leaves alone a goal that is no longer in the week", () => {
    expect(
      settleGoals(
        [weekGoal("a", false)],
        {
          pending: ["a"],
          done: ["gone"],
        },
        "usual",
      ),
    ).toEqual({ pending: ["a"], done: ["gone"] });
  });
});

describe("settleGroups", () => {
  test("moves a habit that was done to the done group, and back when undone (RF-12)", () => {
    const dayHabits = [dayHabit("a", true), dayHabit("b", false)];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["a"], done: ["b"] },
        [],
        null,
        "usual",
      ),
    ).toEqual({ pending: ["b"], done: ["a"] });
  });

  test("leaves the groups as they are when every habit is in its own", () => {
    const groups = { pending: ["b", "a"], done: ["d", "c"] };
    const dayHabits = [
      dayHabit("a", false),
      dayHabit("b", false),
      dayHabit("c", true),
      dayHabit("d", true),
    ];

    expect(settleGroups(dayHabits, groups, [], null, "usual")).toEqual(groups);
  });

  test("puts the habit where the sorting of the day puts it among the ones already there", () => {
    const dayHabits = [
      dayHabit("early", true),
      dayHabit("noon", true),
      dayHabit("moved", true),
      dayHabit("late", true),
    ];
    const reminders = [
      reminder("early", "07:00"),
      reminder("noon", "12:00"),
      reminder("moved", "09:00"),
      reminder("late", "21:00"),
    ];
    const groups = { pending: ["moved"], done: ["early", "noon", "late"] };

    expect(settleGroups(dayHabits, groups, reminders, null, "usual")).toEqual({
      pending: [],
      done: ["early", "moved", "noon", "late"],
    });
  });

  test("puts the habit at the end when the sorting puts it after all the others", () => {
    const dayHabits = [dayHabit("a", false), dayHabit("b", false)];
    const reminders = [reminder("a", "07:00")];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["a"], done: ["b"] },
        reminders,
        null,
        "usual",
      ),
    ).toEqual({ pending: ["a", "b"], done: [] });
  });

  test("sorts by what is overdue on the current day", () => {
    const dayHabits = [dayHabit("next", false), dayHabit("overdue", false)];
    const reminders = [reminder("next", "12:00"), reminder("overdue", "08:00")];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["next"], done: ["overdue"] },
        reminders,
        localTime("10:00"),
        "usual",
      ),
    ).toEqual({ pending: ["overdue", "next"], done: [] });
  });

  test("keeps the places of the others, even if the sorting would now change them", () => {
    const dayHabits = [
      dayHabit("b", false),
      dayHabit("a", false),
      dayHabit("c", true),
    ];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["a", "b", "c"], done: [] },
        [],
        null,
        "usual",
      ),
    ).toEqual({ pending: ["a", "b"], done: ["c"] });
  });

  test("puts the habit where the chosen order puts it (RF-65)", () => {
    const dayHabits = [
      dayHabit("c", false, { name: "Correr" }),
      dayHabit("a", false, { name: "Agua" }),
      dayHabit("l", false, { name: "Leer" }),
    ];
    const reminders = [reminder("l", "06:00")];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["a", "c"], done: ["l"] },
        reminders,
        null,
        "name",
      ),
    ).toEqual({ pending: ["a", "c", "l"], done: [] });
  });

  test("leaves the habits that are no longer there as they are", () => {
    const dayHabits = [dayHabit("a", true)];

    expect(
      settleGroups(
        dayHabits,
        { pending: ["gone", "a"], done: ["also-gone"] },
        [],
        null,
        "usual",
      ),
    ).toEqual({ pending: ["gone"], done: ["also-gone", "a"] });
  });
});
