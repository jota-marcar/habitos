import {
  habit,
  longTermGoal,
  version,
  weeklyGoal,
  weeklyGoalVersion,
} from "@/data/testing/fixtures";
import { localDate } from "@/domain/dates";
import type { DayHabit } from "@/domain/day";
import type {
  GoalNeedingAttention,
  LongTermGoalDigest,
} from "@/domain/long-term-goal-digests";
import type { PendingDigest } from "@/domain/digests";
import type { ProgressDigest } from "@/domain/progress-digests";
import { localTime, type LocalDateTime } from "@/domain/times";
import type { WeekGoal } from "@/domain/weekly-goals";

import type { PlannedNotification } from "./notifier";
import {
  FINAL_NOTICE_ID,
  categoryOf,
  digestNotification,
  finalNoticeNotification,
  horizonOfNotification,
  longTermGoalDigestNotification,
  progressDigestNotification,
  snoozedNotification,
} from "./notification-content";

// Thursday, 12 November 2026, after the habits of the fixtures are created.
const NOW: LocalDateTime = {
  date: localDate("2026-11-12"),
  time: localTime("10:00"),
};

describe("horizonOfNotification", () => {
  test("a progress digest opens the weekly page (RF-49)", () => {
    expect(horizonOfNotification("progress.2026-11-12.20:00")).toBe("weekly");
  });

  test("a long-term goal digest opens the page of long-term goals (RF-63)", () => {
    expect(horizonOfNotification("long-term.2026-11-16.20:00")).toBe(
      "longTerm",
    );
  });

  test("everything else is about habits (RF-26, RF-37)", () => {
    for (const id of [
      "reminder.r1.2026-11-12",
      "digest.2026-11-12.17:00",
      "snooze.h1.2026-11-12.18:00",
    ]) {
      expect(horizonOfNotification(id)).toBe("habits");
    }
  });
});

describe("longTermGoalDigestNotification (RF-63)", () => {
  const behind = (
    name: string,
    value: number,
    target: number,
    unit: string | null,
    amount: number,
  ): GoalNeedingAttention => ({
    goal: longTermGoal(name, {
      name,
      type: "quantitative",
      target,
      unit,
      increment: 1,
    }),
    value,
    done: false,
    reason: "behind",
    target,
    amount,
  });
  const deadline = (name: string, daysLeft: number): GoalNeedingAttention => ({
    goal: longTermGoal(name, { name }),
    value: 0,
    done: false,
    reason: "deadline",
    daysLeft,
  });
  const digest = (...goals: GoalNeedingAttention[]): LongTermGoalDigest => ({
    date: localDate("2026-11-16"),
    time: localTime("20:00"),
    goals,
  });

  test("has no buttons and no habit, and an identifier of its own", () => {
    expect(
      longTermGoalDigestNotification(digest(deadline("Mudanza", 3))),
    ).toMatchObject({
      id: "long-term.2026-11-16.20:00",
      at: { date: "2026-11-16", time: "20:00" },
      title: "Cómo van tus metas",
      habitId: null,
      category: null,
    });
  });

  test("names amounts with how far behind, and yes-or-no goals with what is left", () => {
    const { body } = longTermGoalDigestNotification(
      digest(
        behind("Leer", 8, 24, "libros", 2),
        behind("Flexiones", 1.5, 100, null, 3),
        deadline("Media maratón", 5),
      ),
    );

    expect(body).toBe(
      "Leer 8 de 24 libros, 2 por detrás · Flexiones 1,5 de 100, 3 por detrás · Media maratón, quedan 5 días",
    );
  });

  test("names a limit goal with what it has consumed and how much beyond its share", () => {
    const clothes: GoalNeedingAttention = {
      ...behind("Ropa", 340, 500, "€", 40),
      goal: longTermGoal("Ropa", {
        name: "Ropa",
        type: "limit",
        target: 500,
        unit: "€",
        increment: 10,
      }),
    };

    expect(longTermGoalDigestNotification(digest(clothes)).body).toBe(
      "Ropa 340 de 500 €, 40 de más",
    );
  });

  test("says when it is the last day", () => {
    const { body } = longTermGoalDigestNotification(
      digest(deadline("App", 0), deadline("Mudanza", 1)),
    );

    expect(body).toBe("App, último día · Mudanza, queda 1 día");
  });

  test("names three goals at most, and counts the rest", () => {
    const { body } = longTermGoalDigestNotification(
      digest(
        deadline("A", 1),
        deadline("B", 2),
        deadline("C", 3),
        deadline("D", 4),
        deadline("E", 5),
      ),
    );

    expect(body).toBe(
      "A, queda 1 día · B, quedan 2 días · C, quedan 3 días y 2 más",
    );
  });
});

describe("progressDigestNotification", () => {
  function goal(
    name: string,
    amounts?: { target: number; unit: string | null; value: number },
  ): WeekGoal {
    const quantitative = amounts !== undefined;
    return {
      goal: weeklyGoal(name, {
        name,
        type: quantitative ? "quantitative" : "boolean",
      }),
      version: weeklyGoalVersion(name, {
        target: amounts?.target ?? null,
        unit: amounts?.unit ?? null,
        increment: quantitative ? 1 : null,
      }),
      value: amounts?.value ?? 0,
      done: false,
    };
  }

  function digest(...goals: WeekGoal[]): ProgressDigest {
    return { date: NOW.date, time: localTime("20:00"), goals };
  }

  test("has no buttons and no habit, and an identifier of its own", () => {
    const notification = progressDigestNotification(digest(goal("Leer")));

    expect(notification).toMatchObject({
      id: `progress.${NOW.date}.20:00`,
      at: { date: NOW.date, time: "20:00" },
      habitId: null,
      category: null,
    });
  });

  test("counts one goal in the singular", () => {
    const { title, body } = progressDigestNotification(digest(goal("Leer")));

    expect(title).toBe("Te queda 1 objetivo");
    expect(body).toBe("Leer");
  });

  test("names amounts with what they have, and yes-or-no goals alone", () => {
    const { title, body } = progressDigestNotification(
      digest(
        goal("Proyectos", { target: 5, unit: "h", value: 2 }),
        goal("Correr", { target: 3, unit: null, value: 1 }),
        goal("Llamar a casa"),
      ),
    );

    expect(title).toBe("Te quedan 3 objetivos");
    expect(body).toBe("Proyectos 2 de 5 h · Correr 1 de 3 · Llamar a casa");
  });

  test("names three goals at most, and counts the rest", () => {
    const { title, body } = progressDigestNotification(
      digest(goal("A"), goal("B"), goal("C"), goal("D"), goal("E")),
    );

    expect(title).toBe("Te quedan 5 objetivos");
    expect(body).toBe("A · B · C y 2 más");
  });

  test("shortens a long name, keeping its progress", () => {
    const { body } = progressDigestNotification(
      digest(
        goal("Un objetivo con un nombre muy largo", {
          target: 5,
          unit: "h",
          value: 1.5,
        }),
      ),
    );

    expect(body).toBe("Un objetivo con un nombr… 1,5 de 5 h");
  });
});

describe("digestNotification", () => {
  function digest(...names: string[]): PendingDigest {
    const habits = names.map((name, index): DayHabit => ({
      habit: habit(`h${index}`, { name }),
      version: version(`h${index}`),
      value: 0,
      done: false,
    }));
    return { date: NOW.date, time: localTime("22:00"), habits };
  }

  test("names the only habit left", () => {
    const notification = digestNotification(digest("Leer"));

    expect(notification.title).toBe("Te queda 1 hábito");
    expect(notification.body).toBe("Leer");
  });

  test("names up to three habits, and counts the rest", () => {
    expect(digestNotification(digest("Leer", "Correr", "Meditar")).body).toBe(
      "Leer, Correr y Meditar",
    );
    expect(
      digestNotification(digest("Leer", "Correr", "Meditar", "Agua", "Yoga")),
    ).toMatchObject({
      title: "Te quedan 5 hábitos",
      body: "Leer, Correr, Meditar y 2 más",
    });
  });

  test("shortens the long names, without cutting an emoji in half", () => {
    const notification = digestNotification(
      digest(" Leer ", "Repasar el vocabulario de inglés 📚", "Correr 🏃"),
    );

    expect(notification.body).toBe(
      "Leer, Repasar el vocabulario d… y Correr 🏃",
    );
    expect(
      digestNotification(
        digest("Leer", "🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃"),
      ).body,
    ).toBe("Leer y 🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃🏃…");
  });

  test('says "e" before a word that sounds like "i"', () => {
    expect(digestNotification(digest("Leer", "Ir al gimnasio")).body).toBe(
      "Leer e Ir al gimnasio",
    );
    expect(digestNotification(digest("Leer", "hidratarse")).body).toBe(
      "Leer e hidratarse",
    );
    expect(digestNotification(digest("Leer", "Hierro")).body).toBe(
      "Leer y Hierro",
    );
  });
});

describe("finalNoticeNotification", () => {
  test("asks to open the app, with no habit or buttons (RF-51)", () => {
    const notice = finalNoticeNotification(
      { date: localDate("2026-11-20"), time: localTime("22:00") },
      NOW,
    );

    expect(notice).toEqual({
      id: FINAL_NOTICE_ID,
      at: { date: "2026-11-19", time: "12:00" },
      title: "Tus recordatorios se acaban",
      body: "Abre Hábitos para seguir recibiendo tus recordatorios",
      habitId: null,
      category: null,
    });
    expect(horizonOfNotification(notice.id)).toBe("habits");
  });
});

describe("categoryOf", () => {
  test("leaves out of the identifier the characters iOS does not allow", () => {
    const id = "6f1c-4a:2b";

    expect(categoryOf(habit(id, { type: "quantitative" }))).toBe(
      "reminder_add_6f1c_4a_2b",
    );
  });
});

describe("snoozedNotification", () => {
  test("warns again like the original, with an identifier of its own", () => {
    const original: PlannedNotification = {
      id: "reminder.r1.2026-11-12",
      at: NOW,
      title: "Leer",
      body: null,
      habitId: "read",
      category: "reminder_boolean",
    };
    const at = { date: NOW.date, time: localTime("11:00") };

    expect(snoozedNotification(original, at)).toEqual({
      ...original,
      id: "snooze.read.2026-11-12.11:00",
      at,
    });
  });

  test("no longer explains the gesture, because a button has just been used", () => {
    const original: PlannedNotification = {
      id: "reminder.r1.2026-11-12",
      at: NOW,
      title: "Beber agua",
      body: "Llevas 1 de 2 L\nMantén pulsado para sumar o posponerlo",
      habitId: "water",
      category: "reminder_add_water",
    };
    const hintOnly = {
      ...original,
      body: "Mantén pulsado para marcarlo o posponerlo",
    };
    const at = { date: NOW.date, time: localTime("11:00") };

    expect(snoozedNotification(original, at).body).toBe("Llevas 1 de 2 L");
    expect(snoozedNotification(hintOnly, at).body).toBeNull();
  });

  test("snoozed into the last hour of the day, it no longer offers Posponer", () => {
    const original: PlannedNotification = {
      id: "reminder.r1.2026-11-12",
      at: { date: NOW.date, time: localTime("22:30") },
      title: "Leer",
      body: null,
      habitId: "read",
      category: "reminder_boolean",
    };
    const at = { date: NOW.date, time: localTime("23:30") };

    expect(snoozedNotification(original, at).category).toBe(
      "reminder_boolean_no_snooze",
    );
    expect(
      snoozedNotification({ ...original, category: null }, at).category,
    ).toBeNull();
  });
});
