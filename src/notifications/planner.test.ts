import { saveEntry } from "@/data/entries-repository";
import { addHabit } from "@/data/habits-repository";
import {
  saveLongTermGoal,
  saveLongTermGoalEntry,
} from "@/data/long-term-goals-repository";
import {
  habit,
  longTermGoal,
  openMigratedDatabase,
  version,
  weeklyGoal,
  weeklyGoalVersion,
} from "@/data/testing/fixtures";
import type { TestDatabase } from "@/data/testing/node-database";
import {
  addWeeklyGoal,
  saveWeeklyGoalEntry,
} from "@/data/weekly-goals-repository";
import { localDate } from "@/domain/dates";
import { localTime, type LocalDateTime } from "@/domain/times";

import type { PlannedNotification } from "./notifier";
import {
  FINAL_NOTICE_ID,
  NO_GESTURE_HINT,
  REMINDER_PREFIX,
} from "./notification-content";
import {
  instantOf,
  localDateTimeOf,
  planReminders,
  windowOf,
  type ReminderPlan,
} from "./planner";

let db: TestDatabase;

// Thursday, 12 November 2026, after the habits of the fixtures are created.
const NOW: LocalDateTime = {
  date: localDate("2026-11-12"),
  time: localTime("10:00"),
};

function reminder(habitId: string, time: string) {
  return { id: `${habitId}@${time}`, habitId, time: localTime(time) };
}

function addWater() {
  return addHabit(
    db,
    habit("water", { name: "Beber agua", type: "quantitative" }),
    version("water", { target: 2, unit: "L", increment: 0.25 }),
    [reminder("water", "18:00")],
  );
}

/** The plan at NOW with the reminders only, without the pending digests. */
async function remindersPlanned(): Promise<ReminderPlan> {
  const plan = await planReminders(db, NOW);
  return {
    ...plan,
    notifications: plan.notifications.filter((n) =>
      n.id.startsWith(REMINDER_PREFIX),
    ),
  };
}

beforeEach(async () => {
  db = await openMigratedDatabase();
});

afterEach(() => {
  db.close();
});

describe("localDateTimeOf and instantOf", () => {
  test("go from an instant to its local minute and back", () => {
    const instant = new Date(2026, 10, 12, 8, 30, 45);

    const minute = localDateTimeOf(instant);

    expect(minute).toEqual({ date: "2026-11-12", time: "08:30" });
    expect(instantOf(minute)).toEqual(new Date(2026, 10, 12, 8, 30));
  });
});

describe("planReminders", () => {
  test("a boolean habit warns with its name only, with the buttons of its type", async () => {
    await addHabit(
      db,
      habit("meditate", { name: "Meditar" }),
      version("meditate"),
      [reminder("meditate", "21:00")],
    );

    const { notifications, categories } = await remindersPlanned();

    expect(notifications[0]).toEqual({
      id: "reminder.meditate@21:00.2026-11-12",
      at: { date: "2026-11-12", time: "21:00" },
      title: "Meditar",
      body: null,
      habitId: "meditate",
      category: "reminder_boolean",
    });
    expect(categories).toEqual([
      {
        id: "reminder_boolean",
        buttons: [
          { id: "done", title: "Hecho" },
          { id: "snooze", title: "Posponer 1 h" },
        ],
      },
      {
        id: "reminder_boolean_no_snooze",
        buttons: [{ id: "done", title: "Hecho" }],
      },
    ]);
  });

  test("from 23:00 a reminder does not offer Posponer (RF-25)", async () => {
    await addHabit(db, habit("late"), version("late"), [
      reminder("late", "22:59"),
      reminder("late", "23:00"),
    ]);

    const { notifications } = await remindersPlanned();

    expect(notifications[0].category).toBe("reminder_boolean");
    expect(notifications[1].category).toBe("reminder_boolean_no_snooze");
  });

  test("a quantitative habit says how it is going that day (RF-24)", async () => {
    await addWater();
    await saveEntry(db, {
      id: "e1",
      habitId: "water",
      date: NOW.date,
      value: 1.25,
    });

    const {
      notifications: [today, tomorrow],
    } = await remindersPlanned();

    expect(today.body).toBe("Llevas 1,25 de 2 L");
    expect(tomorrow.body).toBe("Llevas 0 de 2 L");
  });

  test("a quantitative habit has a button with its own increment (RF-25)", async () => {
    await addWater();

    const { notifications, categories } = await remindersPlanned();

    expect(notifications[0].category).toBe("reminder_add_water");
    expect(categories).toEqual([
      {
        id: "reminder_add_water",
        buttons: [
          { id: "add", title: "+0,25 L" },
          { id: "snooze", title: "Posponer 1 h" },
        ],
      },
      {
        id: "reminder_add_water_no_snooze",
        buttons: [{ id: "add", title: "+0,25 L" }],
      },
    ]);
  });

  test("a habit done today stops warning today, but not tomorrow (RF-24)", async () => {
    await addHabit(db, habit("read"), version("read"), [
      reminder("read", "22:00"),
    ]);
    await saveEntry(db, {
      id: "e1",
      habitId: "read",
      date: NOW.date,
      value: 1,
    });

    const { notifications, pendingToday } = await remindersPlanned();

    expect(notifications[0].at).toEqual({ date: "2026-11-13", time: "22:00" });
    expect(pendingToday.has("read")).toBe(false);
  });

  test("a quantitative habit with no unit only shows the amounts", async () => {
    await addHabit(
      db,
      habit("push-ups", { type: "quantitative" }),
      version("push-ups", { target: 20, unit: null, increment: 5 }),
      [reminder("push-ups", "18:00")],
    );

    const { notifications, categories } = await remindersPlanned();

    expect(notifications[0].body).toBe("Llevas 0 de 20");
    expect(categories[0].buttons[0].title).toBe("+5");
  });

  test("lists the habits still pending today", async () => {
    await addWater();

    const { today, pendingToday } = await planReminders(db, NOW);

    expect(today).toBe(NOW.date);
    expect([...pendingToday]).toEqual(["water"]);
  });

  test("warns of the pending habits by default at 21:00, among the reminders (RF-37)", async () => {
    await addWater();
    await addHabit(
      db,
      habit("meditate", { name: "Meditar" }),
      version("meditate"),
    );

    const { notifications } = await planReminders(db, NOW);

    expect(notifications.slice(0, 3).map((n) => n.id)).toEqual([
      "reminder.water@18:00.2026-11-12",
      "digest.2026-11-12.21:00",
      "reminder.water@18:00.2026-11-13",
    ]);
    expect(notifications[1]).toEqual({
      id: "digest.2026-11-12.21:00",
      at: { date: "2026-11-12", time: "21:00" },
      title: "Te quedan 2 hábitos",
      body: "Beber agua y Meditar",
      habitId: null,
      category: null,
    });
  });

  test("does not warn of today's pending habits once all are done (RF-37)", async () => {
    await addHabit(db, habit("read"), version("read"));
    await saveEntry(db, {
      id: "e1",
      habitId: "read",
      date: NOW.date,
      value: 1,
    });

    const { notifications } = await planReminders(db, NOW);

    expect(notifications[0].id).toBe("digest.2026-11-13.21:00");
  });

  test("warns of the pending habits at the time the user chose (RF-37)", async () => {
    await addHabit(db, habit("read"), version("read"));

    const { notifications } = await planReminders(db, NOW, NO_GESTURE_HINT, {
      enabled: true,
      time: localTime("16:30"),
    });

    expect(notifications[0].id).toBe("digest.2026-11-12.16:30");
  });

  test("does not warn of the pending habits if the user disabled it (RF-37)", async () => {
    await addHabit(db, habit("read"), version("read"));

    const { notifications } = await planReminders(db, NOW, NO_GESTURE_HINT, {
      enabled: false,
      time: localTime("21:00"),
    });

    expect(notifications.filter((n) => n.id.startsWith("digest."))).toEqual([]);
  });

  describe("progress digests (RF-49)", () => {
    const MONDAY = localDate("2026-11-09");
    const progressIds = (notifications: readonly PlannedNotification[]) =>
      notifications.filter((n) => n.id.startsWith("progress."));

    function addHours() {
      return addWeeklyGoal(
        db,
        weeklyGoal("hours", {
          name: "Proyectos",
          type: "quantitative",
          firstWeek: MONDAY,
        }),
        weeklyGoalVersion("hours", {
          effectiveFrom: MONDAY,
          target: 5,
          unit: "h",
          increment: 1,
        }),
      );
    }

    test("go in the window, saying how this week is going", async () => {
      await addHours();
      await saveWeeklyGoalEntry(db, {
        id: "e1",
        weeklyGoalId: "hours",
        week: MONDAY,
        value: 2,
      });

      const { notifications } = await planReminders(db, NOW);

      const progress = progressIds(notifications);
      expect(progress.map((n) => n.id)).toEqual([
        "progress.2026-11-12.20:00",
        "progress.2026-11-15.11:00",
        "progress.2026-11-19.20:00",
        "progress.2026-11-22.11:00",
      ]);
      expect(progress[0].body).toBe("Proyectos 2 de 5 h");
      // The next week starts from zero (RF-48).
      expect(progress[2].body).toBe("Proyectos 0 de 5 h");
    });

    test("stop this week once the goal is achieved", async () => {
      await addHours();
      await saveWeeklyGoalEntry(db, {
        id: "e1",
        weeklyGoalId: "hours",
        week: MONDAY,
        value: 5,
      });

      const { notifications } = await planReminders(db, NOW);

      expect(progressIds(notifications).map((n) => n.id)).toEqual([
        "progress.2026-11-19.20:00",
        "progress.2026-11-22.11:00",
      ]);
    });
  });

  describe("long-term goal digests (RF-63)", () => {
    const longTermIds = (notifications: readonly PlannedNotification[]) =>
      notifications.filter((n) => n.id.startsWith("long-term."));

    // 100 km in 100 days from 2 November: on Monday the 16th, 14 days are over.
    const addRun = () =>
      saveLongTermGoal(
        db,
        longTermGoal("run", {
          name: "Correr",
          type: "quantitative",
          target: 100,
          unit: "km",
          increment: 1,
          firstDay: localDate("2026-11-02"),
          deadline: localDate("2027-02-09"),
        }),
      );

    test("go in the window on the next Mondays, naming the goals behind", async () => {
      await addRun();
      await saveLongTermGoalEntry(db, {
        id: "e1",
        longTermGoalId: "run",
        value: 6,
      });

      const { notifications } = await planReminders(db, NOW);

      const digests = longTermIds(notifications);
      expect(digests.map((n) => n.id)).toEqual([
        "long-term.2026-11-16.20:00",
        "long-term.2026-11-23.20:00",
      ]);
      expect(digests[0]).toMatchObject({
        title: "Cómo van tus metas",
        body: "Correr 6 de 100 km, 8 por detrás",
      });
    });

    test("are not sent while the goals are on pace", async () => {
      await addRun();
      await saveLongTermGoalEntry(db, {
        id: "e1",
        longTermGoalId: "run",
        value: 30,
      });

      const { notifications } = await planReminders(db, NOW);

      expect(longTermIds(notifications)).toEqual([]);
    });
  });
});

describe("windowOf", () => {
  function at(id: string, date: string, time: string): PlannedNotification {
    return {
      id,
      at: { date: localDate(date), time: localTime(time) },
      title: id,
      body: null,
      habitId: null,
      category: null,
    };
  }

  test("puts reminders and digests together, soonest first, reminders first at the same minute", () => {
    const window = windowOf(
      [at("r1", "2026-11-12", "17:00"), at("r2", "2026-11-13", "08:00")],
      [
        at("d1", "2026-11-12", "17:00"),
        at("d2", "2026-11-12", "22:00"),
        at("d3", "2026-11-13", "17:00"),
      ],
      NOW,
    );

    expect(window.map((n) => n.id)).toEqual(["r1", "d1", "d2", "r2", "d3"]);
  });

  test("keeps as many as fit, with the last place for the final notice (ADR-0005, RF-51)", () => {
    const reminders = Array.from({ length: 40 }, (_, i) =>
      at(`r${i}`, "2026-11-14", "08:00"),
    );
    const digests = Array.from({ length: 40 }, (_, i) =>
      at(`d${i}`, "2026-11-15", "17:00"),
    );

    const window = windowOf(reminders, digests, NOW);

    expect(window).toHaveLength(60);
    expect(window.filter((n) => n.id === FINAL_NOTICE_ID)).toHaveLength(1);
    expect(window.map((n) => n.id)).toContain("d18");
    expect(window.map((n) => n.id)).not.toContain("d19");
  });

  test("the final notice goes in order, at noon of the day before the last warning", () => {
    const reminders = Array.from({ length: 60 }, (_, i) =>
      at(`r${i}`, i < 30 ? "2026-11-14" : "2026-11-16", "08:00"),
    );

    const window = windowOf(reminders, [], NOW);
    const notice = window.findIndex((n) => n.id === FINAL_NOTICE_ID);

    expect(window[notice].at).toEqual({ date: "2026-11-15", time: "12:00" });
    expect(window[notice - 1].at.date).toBe("2026-11-14");
    expect(window[notice + 1].at.date).toBe("2026-11-16");
  });

  test("has no final notice while everything fits: nothing is left to run out", () => {
    const reminders = Array.from({ length: 59 }, (_, i) =>
      at(`r${i}`, "2026-11-14", "08:00"),
    );

    const window = windowOf(reminders, [], NOW);

    expect(window).toHaveLength(59);
    expect(window.some((n) => n.id === FINAL_NOTICE_ID)).toBe(false);
  });
});

describe("gesture hint (RF-25)", () => {
  const NEW_HINT = { startedOn: null, learned: false };

  async function addRead() {
    await addHabit(db, habit("read", { name: "Leer" }), version("read"), [
      reminder("read", "21:00"),
    ]);
  }

  function reminderBodies(plan: ReminderPlan) {
    return plan.notifications
      .filter((n) => n.id.startsWith(REMINDER_PREFIX))
      .map((n) => n.body);
  }

  test("a boolean reminder explains the gesture from its first day", async () => {
    await addRead();

    const plan = await planReminders(db, NOW, NEW_HINT);

    expect(plan.gestureHintStartedOn).toBe("2026-11-12");
    expect(reminderBodies(plan)[0]).toBe(
      "Mantén pulsado para marcarlo o posponerlo",
    );
  });

  test("a quantitative reminder explains it after its progress", async () => {
    await addWater();

    const plan = await planReminders(db, NOW, NEW_HINT);

    expect(reminderBodies(plan)[0]).toBe(
      "Llevas 0 de 2 L\nMantén pulsado para sumar o posponerlo",
    );
  });

  test("a reminder that cannot be snoozed does not mention it", async () => {
    await addHabit(db, habit("read", { name: "Leer" }), version("read"), [
      reminder("read", "23:30"),
    ]);

    const plan = await planReminders(db, NOW, NEW_HINT);

    expect(reminderBodies(plan)[0]).toBe("Mantén pulsado para marcarlo");
  });

  test("stops after seven days, counted from the first reminder", async () => {
    await addRead();

    const plan = await planReminders(db, NOW, NEW_HINT);
    const bodies = reminderBodies(plan);

    expect(bodies.slice(0, 7).every((body) => body !== null)).toBe(true);
    expect(bodies[7]).toBeNull();
  });

  test("keeps the day it started on", async () => {
    await addRead();

    const plan = await planReminders(db, NOW, {
      startedOn: localDate("2026-11-06"),
      learned: false,
    });

    expect(plan.gestureHintStartedOn).toBe("2026-11-06");
    expect(reminderBodies(plan)[0]).not.toBeNull();
    expect(reminderBodies(plan)[1]).toBeNull();
  });

  test("does not start without reminders", async () => {
    const plan = await planReminders(db, NOW, NEW_HINT);

    expect(plan.gestureHintStartedOn).toBeNull();
  });

  test("disappears once a button has been used", async () => {
    await addRead();

    const plan = await planReminders(db, NOW, {
      startedOn: NOW.date,
      learned: true,
    });

    expect(reminderBodies(plan).every((body) => body === null)).toBe(true);
  });

  test("the digests never explain it, because they have no buttons", async () => {
    await addRead();

    const plan = await planReminders(db, NOW, NEW_HINT);
    const digest = plan.notifications.find((n) => n.habitId === null);

    expect(digest?.body).toBe("Leer");
  });
});
