import {
  EVERY_DAY,
  NO_DAYS,
  isScheduledOn,
  isValidScheduledDays,
} from "./schedule";

describe("isScheduledOn", () => {
  // The mask is shared with the backend: Monday is bit 0 and Sunday is bit 6.
  test("checks a single weekday", () => {
    const weekdaysOnly = 0b0011111;
    expect(isScheduledOn(weekdaysOnly, 0)).toBe(true);
    expect(isScheduledOn(weekdaysOnly, 4)).toBe(true);
    expect(isScheduledOn(weekdaysOnly, 5)).toBe(false);
    expect(isScheduledOn(weekdaysOnly, 6)).toBe(false);
  });
});

describe("isValidScheduledDays", () => {
  test("accepts every mask from no days to every day", () => {
    expect(isValidScheduledDays(NO_DAYS)).toBe(true);
    expect(isValidScheduledDays(0b0010101)).toBe(true);
    expect(isValidScheduledDays(EVERY_DAY)).toBe(true);
  });

  test.each([
    ["a bit beyond Sunday", 0b10000000],
    ["a negative number", -1],
    ["a decimal number", 1.5],
    ["NaN", Number.NaN],
  ])("rejects %s", (_case, value) => {
    expect(isValidScheduledDays(value)).toBe(false);
  });
});
