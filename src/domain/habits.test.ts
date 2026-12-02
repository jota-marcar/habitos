import { localDate } from "./dates";
import {
  DEFAULT_SCHEDULED_DAYS,
  archiveHabit,
  canArchiveHabit,
  canEditHabit,
  changeConfig,
  changesApplyFrom,
  createHabit,
  recolorHabit,
  renameHabit,
  startOfNewHabit,
  type Habit,
  type HabitConfig,
  type HabitVersion,
  type NewHabit,
} from "./habits";
import {
  DEFAULT_INCREMENT,
  TRACKED_COLORS,
  MAX_NAME_LENGTH,
  MAX_UNIT_LENGTH,
  limitedText,
  parseTrackedColor,
} from "./tracked";
import { versionOn } from "./versions";
import { EVERY_DAY, NO_DAYS } from "./schedule";
import { scheduledDaysFrom } from "./testing/schedule";

const today = localDate("2026-10-28");
const ids = { habitId: "habit-1", versionId: "version-1" };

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
const meditate: NewHabit = {
  name: "Meditar",
  type: "boolean",
  color: null,
  recurring: true,
  config: booleanConfig,
};
const water: NewHabit = {
  name: "Beber agua",
  type: "quantitative",
  color: null,
  recurring: true,
  config: waterConfig,
};

function errorsOf(input: NewHabit) {
  const result = createHabit(input, ids, today);
  return result.ok ? [] : result.errors;
}

function created(input: NewHabit) {
  const result = createHabit(input, ids, today);
  if (!result.ok) throw new Error(`Unexpected errors: ${result.errors}`);
  return result.value;
}

describe("parseTrackedColor", () => {
  test("the palette has 12 colors, all different (RF-06)", () => {
    expect(new Set(TRACKED_COLORS).size).toBe(12);
  });

  test.each(TRACKED_COLORS)("reads %s", (color) => {
    expect(parseTrackedColor(color)).toBe(color);
  });

  test("a habit without a color has none", () => {
    expect(parseTrackedColor(null)).toBeNull();
  });

  test("a color that is not in the palette is read as none", () => {
    expect(parseTrackedColor("magenta")).toBeNull();
    expect(parseTrackedColor("")).toBeNull();
  });
});

describe("startOfNewHabit", () => {
  test("a habit created from a future day starts that day (RF-06)", () => {
    const tomorrow = localDate("2026-10-29");
    expect(startOfNewHabit(tomorrow, today)).toBe(tomorrow);
  });

  test("a habit created from today starts today", () => {
    expect(startOfNewHabit(today, today)).toBe(today);
  });

  test("a habit created from a past day starts today, not in the past", () => {
    expect(startOfNewHabit(localDate("2026-10-01"), today)).toBe(today);
  });
});

describe("createHabit", () => {
  test("the habit and its first version start on the given day (RF-06)", () => {
    const start = localDate("2026-11-02");
    const result = createHabit(meditate, ids, start);
    if (!result.ok) throw new Error(`Unexpected errors: ${result.errors}`);
    expect(result.value.habit.createdOn).toBe(start);
    expect(result.value.version.effectiveFrom).toBe(start);
  });

  test("gives the habit its color, or none (RF-06)", () => {
    const colored = createHabit({ ...meditate, color: "teal" }, ids, today);
    const plain = createHabit(meditate, ids, today);

    expect(colored.ok && colored.value.habit.color).toBe("teal");
    expect(plain.ok && plain.value.habit.color).toBeNull();
  });

  test("creates a boolean habit with its first version effective today", () => {
    expect(created(meditate)).toEqual({
      habit: {
        id: "habit-1",
        name: "Meditar",
        type: "boolean",
        color: null,
        createdOn: today,
        archivedOn: null,
        recurring: true,
      },
      version: {
        ...booleanConfig,
        id: "version-1",
        habitId: "habit-1",
        effectiveFrom: today,
      },
    });
  });

  test("creates a quantitative habit with target, unit and increment", () => {
    const { habit, version } = created(water);
    expect(habit.type).toBe("quantitative");
    expect(version).toMatchObject({ target: 2, unit: "L", increment: 0.25 });
  });

  test("trims the name and the unit", () => {
    const { habit, version } = created({
      ...water,
      name: "  Beber agua ",
      config: { ...waterConfig, unit: " L " },
    });
    expect(habit.name).toBe("Beber agua");
    expect(version.unit).toBe("L");
  });

  test("the defaults are every day and an increment of 1 (RF-06)", () => {
    expect(DEFAULT_SCHEDULED_DAYS).toBe(EVERY_DAY);
    expect(DEFAULT_INCREMENT).toBe(1);
  });

  test.each(["", "   "])("rejects the empty name %j", (name) => {
    expect(errorsOf({ ...meditate, name })).toEqual(["name_empty"]);
  });

  test("accepts a name of 40 characters, not counting the surrounding spaces", () => {
    const name = ` ${"a".repeat(MAX_NAME_LENGTH)} `;
    expect(errorsOf({ ...meditate, name })).toEqual([]);
  });

  test("rejects a name longer than 40 characters", () => {
    const name = "a".repeat(MAX_NAME_LENGTH + 1);
    expect(errorsOf({ ...meditate, name })).toEqual(["name_too_long"]);
  });

  test("counts an emoji as a single character", () => {
    const name = "🧘".repeat(MAX_NAME_LENGTH);
    expect(errorsOf({ ...meditate, name })).toEqual([]);
  });

  test("requires at least one scheduled day", () => {
    const config = { ...booleanConfig, scheduledDays: NO_DAYS };
    expect(errorsOf({ ...meditate, config })).toEqual(["scheduled_days_empty"]);
  });

  test("rejects a scheduled days mask that is not valid", () => {
    const config = { ...booleanConfig, scheduledDays: 128 };
    expect(errorsOf({ ...meditate, config })).toEqual([
      "scheduled_days_invalid",
    ]);
  });

  test.each([
    ["a target", { target: 2 }],
    ["a unit", { unit: "L" }],
    ["an increment", { increment: 1 }],
  ])("a boolean habit cannot have %s", (_case, extra) => {
    const config = { ...booleanConfig, ...extra };
    expect(errorsOf({ ...meditate, config })).toEqual(["amounts_not_allowed"]);
  });

  test.each([
    ["missing", null],
    ["zero", 0],
    ["negative", -1],
    ["not finite", Number.POSITIVE_INFINITY],
  ])("rejects a target that is %s", (_case, target) => {
    const config = { ...waterConfig, target };
    expect(errorsOf({ ...water, config })).toEqual(["target_not_positive"]);
  });

  test("rejects a target with more than 2 decimals", () => {
    const config = { ...waterConfig, target: 1.234 };
    expect(errorsOf({ ...water, config })).toEqual(["target_too_precise"]);
  });

  test.each([
    ["missing", null],
    ["empty", ""],
    ["blank", "  "],
  ])("rejects a unit that is %s", (_case, unit) => {
    const config = { ...waterConfig, unit };
    expect(errorsOf({ ...water, config })).toEqual(["unit_empty"]);
  });

  test("accepts a unit of 10 characters and rejects a longer one", () => {
    const fits = { ...waterConfig, unit: "a".repeat(MAX_UNIT_LENGTH) };
    const tooLong = { ...waterConfig, unit: "a".repeat(MAX_UNIT_LENGTH + 1) };
    expect(errorsOf({ ...water, config: fits })).toEqual([]);
    expect(errorsOf({ ...water, config: tooLong })).toEqual(["unit_too_long"]);
  });

  test.each([
    ["missing", null],
    ["zero", 0],
    ["negative", -0.25],
  ])("rejects an increment that is %s", (_case, increment) => {
    const config = { ...waterConfig, increment };
    expect(errorsOf({ ...water, config })).toEqual(["increment_not_positive"]);
  });

  test("rejects an increment with more than 2 decimals", () => {
    const config = { ...waterConfig, increment: 0.125 };
    expect(errorsOf({ ...water, config })).toEqual(["increment_too_precise"]);
  });

  test("rejects a target or an increment above the maximum", () => {
    const target = { ...waterConfig, target: 1_000_000 };
    const increment = { ...waterConfig, increment: 1_000_000 };

    expect(errorsOf({ ...water, config: target })).toEqual([
      "target_too_large",
    ]);
    expect(errorsOf({ ...water, config: increment })).toEqual([
      "increment_too_large",
    ]);
  });

  describe("a one-off habit (RF-06)", () => {
    const shopping: NewHabit = { ...meditate, recurring: false };

    test("is not recurring", () => {
      expect(created(shopping).habit.recurring).toBe(false);
    });

    test("is due on the weekday of its day only, whatever the days it is given", () => {
      const wednesday = scheduledDaysFrom([2]);
      expect(created(shopping).version.scheduledDays).toBe(wednesday);
      expect(
        created({
          ...shopping,
          config: { ...booleanConfig, scheduledDays: NO_DAYS },
        }).version.scheduledDays,
      ).toBe(wednesday);
    });

    test("is due on the weekday of the day it starts", () => {
      const result = createHabit(shopping, ids, localDate("2026-11-01"));
      expect(result.ok && result.value.version.scheduledDays).toBe(
        scheduledDaysFrom([6]),
      );
    });
  });

  test("reports every error at once", () => {
    const config = {
      scheduledDays: NO_DAYS,
      target: 0,
      unit: "",
      increment: 0,
    };
    expect(
      errorsOf({
        name: "",
        type: "quantitative",
        color: null,
        recurring: true,
        config,
      }),
    ).toEqual([
      "name_empty",
      "scheduled_days_empty",
      "target_not_positive",
      "unit_empty",
      "increment_not_positive",
    ]);
  });
});

describe("limitedText", () => {
  test("leaves a text that fits as it is, with its spaces", () => {
    expect(limitedText(" abc ", 3)).toBe(" abc ");
  });

  test("cuts a longer one, keeping the spaces before it", () => {
    expect(limitedText("  abcd", 3)).toBe("  abc");
  });

  test("counts an emoji as one character and never splits it", () => {
    expect(limitedText("🧘🧘🧘", 2)).toBe("🧘🧘");
  });
});

describe("renameHabit", () => {
  const { habit } = created(meditate);

  test("changes the name, trimmed, and nothing else", () => {
    expect(renameHabit(habit, " Meditación ")).toEqual({
      ok: true,
      value: { ...habit, name: "Meditación" },
    });
  });

  test("rejects an empty name", () => {
    expect(renameHabit(habit, " ")).toEqual({
      ok: false,
      errors: ["name_empty"],
    });
  });
});

describe("recolorHabit", () => {
  const habit: Habit = {
    id: "habit-1",
    name: "Meditar",
    type: "boolean",
    color: "teal",
    createdOn: today,
    archivedOn: null,
    recurring: true,
  };

  test("changes the color and nothing else", () => {
    expect(recolorHabit(habit, "pink")).toEqual({ ...habit, color: "pink" });
  });

  test("takes the color away", () => {
    expect(recolorHabit(habit, null)).toEqual({ ...habit, color: null });
  });
});

describe("archiveHabit", () => {
  const { habit } = created(meditate);

  test("archives the habit as of today", () => {
    expect(archiveHabit(habit, today)).toEqual({ ...habit, archivedOn: today });
  });

  test("keeps the original date if it was already archived", () => {
    const archived = archiveHabit(habit, today);
    expect(archiveHabit(archived, localDate("2026-11-05"))).toBe(archived);
  });

  test("leaves a one-off habit as it is: it ends with its day", () => {
    const oneOff = { ...habit, recurring: false };
    expect(archiveHabit(oneOff, today)).toBe(oneOff);
  });
});

describe("canArchiveHabit", () => {
  const { habit } = created(meditate);

  test("a recurring habit can be archived, once (RF-10)", () => {
    expect(canArchiveHabit(habit)).toBe(true);
    expect(canArchiveHabit(archiveHabit(habit, today))).toBe(false);
  });

  test("a one-off habit cannot be archived", () => {
    expect(canArchiveHabit({ ...habit, recurring: false })).toBe(false);
  });
});

describe("canEditHabit", () => {
  const { habit } = created(meditate);
  const tomorrow = localDate("2026-10-29");

  test("a recurring habit can be edited until it is archived (RF-08)", () => {
    expect(canEditHabit(habit, tomorrow)).toBe(true);
    expect(canEditHabit(archiveHabit(habit, today), today)).toBe(false);
  });

  test("a one-off habit can be edited until its day has passed", () => {
    const oneOff = { ...habit, recurring: false };
    expect(canEditHabit(oneOff, today)).toBe(true);
    expect(canEditHabit(oneOff, localDate("2026-10-27"))).toBe(true);
    expect(canEditHabit(oneOff, tomorrow)).toBe(false);
  });
});

describe("versionOn", () => {
  const version = (id: string, effectiveFrom: string): HabitVersion => ({
    ...waterConfig,
    id,
    habitId: "habit-1",
    effectiveFrom: localDate(effectiveFrom),
  });
  // Deliberately out of order: the result must not depend on the order.
  const versions = [
    version("v2", "2026-10-20"),
    version("v1", "2026-10-01"),
    version("v3", "2026-11-01"),
  ];

  test.each([
    ["before the first version", "2026-09-30", null],
    ["the day the first version starts", "2026-10-01", "v1"],
    ["between two versions", "2026-10-19", "v1"],
    ["the day a later version starts", "2026-10-20", "v2"],
    ["the day before the next version", "2026-10-31", "v2"],
    ["after the last version", "2027-01-01", "v3"],
  ])("%s", (_case, date, expectedId) => {
    expect(versionOn(versions, localDate(date))?.id ?? null).toBe(expectedId);
  });

  test("a habit with no versions has no configuration", () => {
    expect(versionOn([], today)).toBeNull();
  });
});

describe("changeConfig", () => {
  const createdOn = localDate("2026-10-01");
  const habit: Habit = {
    id: "habit-1",
    name: "Beber agua",
    type: "quantitative",
    color: null,
    createdOn,
    archivedOn: null,
    recurring: true,
  };
  const first: HabitVersion = {
    ...waterConfig,
    id: "v1",
    habitId: "habit-1",
    effectiveFrom: createdOn,
  };
  const newTarget: HabitConfig = { ...waterConfig, target: 3 };

  function changed(
    versions: readonly HabitVersion[],
    config: HabitConfig,
    newVersionId = "v2",
  ) {
    const result = changeConfig(habit, versions, config, newVersionId, today);
    if (!result.ok) throw new Error(`Unexpected errors: ${result.errors}`);
    return result.value;
  }

  test("adds a version effective today and keeps the past ones (RF-09)", () => {
    const versions = changed([first], newTarget);
    expect(versions).toEqual([
      first,
      { ...newTarget, id: "v2", habitId: "habit-1", effectiveFrom: today },
    ]);
    expect(versionOn(versions, localDate("2026-10-27"))?.target).toBe(2);
    expect(versionOn(versions, today)?.target).toBe(3);
  });

  test("updates today's version instead of adding another one", () => {
    const once = changed([first], newTarget, "v2");
    const twice = changed(
      once,
      { ...newTarget, scheduledDays: scheduledDaysFrom([0, 2, 4]) },
      "v3",
    );
    expect(twice).toHaveLength(2);
    expect(twice[1]).toMatchObject({
      id: "v2",
      effectiveFrom: today,
      target: 3,
      scheduledDays: scheduledDaysFrom([0, 2, 4]),
    });
  });

  test("updates the first version if the habit was created today", () => {
    const createdToday: HabitVersion = { ...first, effectiveFrom: today };
    expect(changed([createdToday], newTarget)).toEqual([
      { ...createdToday, target: 3 },
    ]);
  });

  test("changes nothing if the configuration is the same", () => {
    const versions = [first];
    expect(changed(versions, { ...waterConfig, unit: " L " })).toBe(versions);
  });

  test("rejects a configuration that is not valid for the type of habit", () => {
    const result = changeConfig(habit, [first], booleanConfig, "v2", today);
    expect(result).toEqual({
      ok: false,
      errors: ["target_not_positive", "unit_empty", "increment_not_positive"],
    });
  });

  test("adds the first version to a habit that has none", () => {
    expect(changed([], newTarget)).toEqual([
      { ...newTarget, id: "v2", habitId: "habit-1", effectiveFrom: today },
    ]);
  });

  test("keeps the day of a one-off habit, whatever the days it is given (RF-06)", () => {
    const oneOff: Habit = { ...habit, createdOn: today, recurring: false };
    const own: HabitVersion = {
      ...first,
      effectiveFrom: today,
      scheduledDays: scheduledDaysFrom([2]),
    };
    const result = changeConfig(
      oneOff,
      [own],
      { ...newTarget, scheduledDays: EVERY_DAY },
      "v2",
      today,
    );
    expect(result).toEqual({ ok: true, value: [{ ...own, target: 3 }] });
  });

  describe("a habit that has not started yet", () => {
    const start = localDate("2026-11-02");
    const planned: Habit = { ...habit, createdOn: start };
    const plannedFirst: HabitVersion = { ...first, effectiveFrom: start };

    test("updates its first version, effective the day it starts (RF-09)", () => {
      const result = changeConfig(
        planned,
        [plannedFirst],
        newTarget,
        "v2",
        today,
      );
      expect(result).toEqual({
        ok: true,
        value: [{ ...plannedFirst, target: 3 }],
      });
    });

    test("adds a version from the day it starts if it has none", () => {
      const result = changeConfig(planned, [], newTarget, "v2", today);
      expect(result).toEqual({
        ok: true,
        value: [
          { ...newTarget, id: "v2", habitId: "habit-1", effectiveFrom: start },
        ],
      });
    });
  });
});

describe("changesApplyFrom", () => {
  const habit: Habit = {
    id: "habit-1",
    name: "Meditar",
    type: "boolean",
    color: null,
    createdOn: localDate("2026-10-01"),
    archivedOn: null,
    recurring: true,
  };

  test("the changes to a habit that has started apply from today (RF-09)", () => {
    expect(changesApplyFrom(habit, today)).toBe(today);
  });

  test("the changes to a habit created today apply from today", () => {
    expect(changesApplyFrom({ ...habit, createdOn: today }, today)).toBe(today);
  });

  test("the changes to a habit that has not started apply from the day it starts", () => {
    const start = localDate("2026-11-02");
    expect(changesApplyFrom({ ...habit, createdOn: start }, today)).toBe(start);
  });
});
