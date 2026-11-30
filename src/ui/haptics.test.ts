import * as Haptics from "expo-haptics";

import { playOptionsOpened, playRecorded, recordedFeedback } from "./haptics";

jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
}));

const haptics = jest.mocked(Haptics);

beforeEach(() => jest.clearAllMocks());

describe("recordedFeedback", () => {
  const water = { target: 2 };
  const sweets = { target: 3 };

  test("a tap that does the habit is a finished task", () => {
    expect(recordedFeedback("quantitative", water, false, 2)).toBe("done");
    expect(recordedFeedback("boolean", { target: null }, false, 1)).toBe(
      "done",
    );
  });

  test.each([
    ["adds without reaching the target", "quantitative", false, 1],
    ["unmarks the habit", "boolean", true, 0],
    ["adds past the target", "quantitative", true, 3],
  ] as const)("a tap that %s is a change", (_, type, wasDone, value) => {
    expect(
      recordedFeedback(
        type,
        type === "boolean" ? { target: null } : water,
        wasDone,
        value,
      ),
    ).toBe("changed");
  });

  test("a tap within the target of a limit habit is a change, also reaching it (RF-39)", () => {
    expect(recordedFeedback("limit", sweets, false, 1)).toBe("changed");
    expect(recordedFeedback("limit", sweets, false, 3)).toBe("changed");
    // A past day within its target is done; recording in it is never a finished task.
    expect(recordedFeedback("limit", sweets, true, 2)).toBe("changed");
  });

  test("a tap that leaves a limit habit over its target is a warning (RF-39, RF-64)", () => {
    expect(recordedFeedback("limit", sweets, false, 4)).toBe("exceeded");
    expect(recordedFeedback("limit", sweets, false, 5)).toBe("exceeded");
  });
});

describe("playRecorded", () => {
  test("a habit done gets the success notification of iOS", () => {
    playRecorded("done");
    expect(haptics.notificationAsync).toHaveBeenCalledWith("success");
    expect(haptics.selectionAsync).not.toHaveBeenCalled();
  });

  test("a limit exceeded gets the warning notification of iOS", () => {
    playRecorded("exceeded");
    expect(haptics.notificationAsync).toHaveBeenCalledWith("warning");
    expect(haptics.selectionAsync).not.toHaveBeenCalled();
  });

  test("any other change gets the selection tick", () => {
    playRecorded("changed");
    expect(haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(haptics.notificationAsync).not.toHaveBeenCalled();
  });

  test("a failure is ignored", async () => {
    haptics.selectionAsync.mockRejectedValueOnce(new Error("unavailable"));
    expect(() => playRecorded("changed")).not.toThrow();
    await Promise.resolve();
  });
});

describe("playOptionsOpened", () => {
  test("is a light impact, like a context menu of iOS", () => {
    playOptionsOpened();
    expect(haptics.impactAsync).toHaveBeenCalledWith("light");
  });
});
