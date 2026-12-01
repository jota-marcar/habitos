import { localDate } from "@/domain/dates";
import { localTime, type LocalDateTime } from "@/domain/times";

import type { PlannedNotification } from "./notifier";
import {
  FINAL_NOTICE_ID,
  finalNoticeNotification,
} from "./notification-content";
import {
  serialized,
  signatureOf,
  syncNotifications,
} from "./notification-sync";
import type { ReminderPlan } from "./planner";
import { fakeNotifier } from "./testing/fake-notifier";

// Thursday, 12 November 2026, after the habits of the fixtures are created.
const NOW: LocalDateTime = {
  date: localDate("2026-11-12"),
  time: localTime("10:00"),
};

describe("syncNotifications", () => {
  function planned(id: string, time = "21:00"): PlannedNotification {
    return {
      id: `reminder.${id}`,
      at: { date: NOW.date, time: localTime(time) },
      title: id,
      body: null,
      habitId: id,
      category: "reminder_boolean",
    };
  }

  function plan(
    notifications: PlannedNotification[],
    changes: Partial<ReminderPlan> = {},
  ): ReminderPlan {
    return {
      notifications,
      categories: [],
      today: NOW.date,
      pendingToday: new Set(),
      gestureHintStartedOn: null,
      ...changes,
    };
  }

  test("schedules the planned notifications that are missing", async () => {
    const { notifier, scheduled } = fakeNotifier();

    await syncNotifications(notifier, plan([planned("a"), planned("b")]));

    expect([...scheduled.keys()]).toEqual(["reminder.a", "reminder.b"]);
    expect(scheduled.get("reminder.a")).toBe(signatureOf(planned("a")));
  });

  test("leaves alone those already scheduled as planned", async () => {
    const { notifier, log } = fakeNotifier([
      { id: "reminder.a", signature: signatureOf(planned("a")) },
    ]);

    await syncNotifications(notifier, plan([planned("a")]));

    expect(log).toEqual([]);
  });

  test("schedules again those whose instant moved with the time zone", async () => {
    const { notifier, log } = fakeNotifier([
      {
        id: "reminder.a",
        signature: signatureOf(planned("a"), new Date(0)),
      },
    ]);

    await syncNotifications(notifier, plan([planned("a")]));

    expect(log).toEqual(["schedule reminder.a"]);
  });

  test("a notification that iOS rejects does not stop the ones after it", async () => {
    const { notifier, scheduled } = fakeNotifier();
    const rejected = new Error("the moment has passed");
    const schedule = notifier.schedule;
    notifier.schedule = async (notification, signature) => {
      if (notification.id === "reminder.a") throw rejected;
      await schedule(notification, signature);
    };

    await expect(
      syncNotifications(notifier, plan([planned("a"), planned("b")])),
    ).rejects.toBe(rejected);

    expect([...scheduled.keys()]).toEqual(["reminder.b"]);
  });

  test("a cancellation that fails does not stop the notifications to schedule", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "reminder.old", signature: "old" },
      { id: "snooze.h1.2026-11-11.10:00", signature: "old" },
    ]);
    notifier.cancel = () => Promise.reject(new Error("no"));

    await expect(
      syncNotifications(notifier, plan([planned("a")])),
    ).rejects.toThrow("no");

    expect(scheduled.has("reminder.a")).toBe(true);
  });

  test("a category that fails is registered again on the next refresh", async () => {
    const { notifier } = fakeNotifier();
    const category = {
      id: "reminder_boolean",
      buttons: [{ id: "done", title: "Hecho" }],
    };
    const known = new Map<string, string>();
    const setCategory = notifier.setCategory;
    notifier.setCategory = () => Promise.reject(new Error("no"));

    await expect(
      syncNotifications(
        notifier,
        plan([planned("a")], { categories: [category] }),
        known,
      ),
    ).rejects.toThrow("no");
    expect(known.has(category.id)).toBe(false);

    notifier.setCategory = setCategory;
    await syncNotifications(
      notifier,
      plan([planned("a")], { categories: [category] }),
      known,
    );

    expect(known.has(category.id)).toBe(true);
  });

  test("replaces the final notice in place when it moves (RF-51)", async () => {
    const notice = (date: string) =>
      finalNoticeNotification(
        { date: localDate(date), time: localTime("22:00") },
        NOW,
      );
    const { notifier, scheduled, log } = fakeNotifier([
      { id: FINAL_NOTICE_ID, signature: signatureOf(notice("2026-11-20")) },
    ]);

    await syncNotifications(notifier, plan([notice("2026-11-21")]));

    expect(log).toEqual([`schedule ${FINAL_NOTICE_ID}`]);
    expect(scheduled.get(FINAL_NOTICE_ID)).toBe(
      signatureOf(notice("2026-11-21")),
    );
  });

  test("cancels the final notice once the window no longer has it", async () => {
    const { notifier, log } = fakeNotifier([
      { id: FINAL_NOTICE_ID, signature: "old" },
    ]);

    await syncNotifications(notifier, plan([]));

    expect(log).toEqual([`cancel ${FINAL_NOTICE_ID}`]);
  });

  test("schedules again those that have changed", async () => {
    const { notifier, scheduled, log } = fakeNotifier([
      { id: "reminder.a", signature: signatureOf(planned("a", "08:00")) },
    ]);

    await syncNotifications(notifier, plan([planned("a", "09:00")]));

    // Replaced without cancelling: if iOS suspends the app, no reminder is lost.
    expect(log).toEqual(["schedule reminder.a"]);
    expect(scheduled.get("reminder.a")).toBe(
      signatureOf(planned("a", "09:00")),
    );
  });

  test("cancels the reminders that no longer warn", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "reminder.a", signature: signatureOf(planned("a")) },
      { id: "reminder.old", signature: null },
    ]);

    await syncNotifications(notifier, plan([planned("a")]));

    expect([...scheduled.keys()]).toEqual(["reminder.a"]);
  });

  test("cancels the pending digests that no longer warn (RF-37)", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "digest.2026-11-12.17:00", signature: null },
    ]);

    await syncNotifications(notifier, plan([]));

    expect(scheduled.size).toBe(0);
  });

  test("cancels the progress digests that no longer warn (RF-49)", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "progress.2026-11-12.20:00", signature: null },
    ]);

    await syncNotifications(notifier, plan([]));

    expect(scheduled.size).toBe(0);
  });

  test("keeps the snoozed reminders of habits still pending today", async () => {
    const { notifier, log } = fakeNotifier([
      { id: "snooze.a.2026-11-12.11:00", signature: null },
    ]);

    await syncNotifications(
      notifier,
      plan([], { pendingToday: new Set(["a"]) }),
    );

    expect(log).toEqual([]);
  });

  test("cancels the snoozed reminders of habits done, archived or deleted (RF-24)", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "snooze.a.2026-11-12.11:00", signature: null },
    ]);

    await syncNotifications(notifier, plan([]));

    expect(scheduled.size).toBe(0);
  });

  test("cancels the snoozed reminders of other days", async () => {
    const { notifier, scheduled } = fakeNotifier([
      { id: "snooze.a.2026-11-11.23:00", signature: null },
    ]);

    await syncNotifications(
      notifier,
      plan([], { pendingToday: new Set(["a"]) }),
    );

    expect(scheduled.size).toBe(0);
  });

  test("leaves alone the notifications that are not reminders", async () => {
    const { notifier, log } = fakeNotifier([{ id: "other", signature: null }]);

    await syncNotifications(notifier, plan([]));

    expect(log).toEqual([]);
  });

  test("registers the categories only when they are new or have changed", async () => {
    const { notifier, log } = fakeNotifier();
    const known = new Map<string, string>();
    const category = (title: string) => ({
      id: "reminder_add_water",
      buttons: [{ id: "add", title }],
    });

    await syncNotifications(
      notifier,
      plan([], { categories: [category("+1 L")] }),
      known,
    );
    await syncNotifications(
      notifier,
      plan([], { categories: [category("+1 L")] }),
      known,
    );
    await syncNotifications(
      notifier,
      plan([], { categories: [category("+2 L")] }),
      known,
    );

    expect(log).toEqual([
      "category reminder_add_water",
      "category reminder_add_water",
    ]);
  });
});

describe("serialized", () => {
  test("runs one call at a time and merges those waiting to start", async () => {
    const started: number[] = [];
    let release: () => void = () => undefined;
    let runs = 0;
    const run = serialized(async () => {
      started.push(++runs);
      if (runs === 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
    });

    const first = run();
    await Promise.resolve();
    const second = run();
    const third = run();
    expect(second).toBe(third);
    expect(started).toEqual([1]);

    release();
    await Promise.all([first, second, third]);
    expect(started).toEqual([1, 2]);
  });

  test("a failed call does not block the next ones", async () => {
    let fail = true;
    const run = serialized(async () => {
      if (fail) throw new Error("failed");
    });

    await expect(run()).rejects.toThrow("failed");
    fail = false;
    await expect(run()).resolves.toBeUndefined();
  });
});
