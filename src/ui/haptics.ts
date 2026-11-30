// Haptic feedback, with the generators of iOS itself, as its own apps use them:
// - a habit that is done by a tap gets the success notification, the one of a finished task;
// - a tap that leaves a limit habit over its target gets the warning notification (RF-64);
// - any other tap that records something (adding without reaching the target, unmarking) gets
//   the selection tick, the subtlest one;
// - holding a habit to open its options gets a light impact, like a context menu of iOS.
// Nothing else vibrates: the sheets of iOS do not. iOS skips it all by itself when the system
// haptics are off, in Low Power Mode and while the camera or dictation are in use.

import * as Haptics from "expo-haptics";

import { isDone, isOverLimit } from "@/domain/day";
import type { Amounts, HabitType } from "@/domain/tracked";

/** What a tap on a habit did to it. */
export type RecordedFeedback = "done" | "exceeded" | "changed";

/**
 * What a tap that records `value` did to a habit or goal of `type` that was done or not
 * (RF-39). A limit habit is never done by a tap: its day has to end (RF-64).
 */
export function recordedFeedback(
  type: HabitType,
  amounts: Pick<Amounts, "target">,
  wasDone: boolean,
  value: number,
): RecordedFeedback {
  if (type === "limit") {
    return isOverLimit(amounts, value) ? "exceeded" : "changed";
  }
  return !wasDone && isDone(type, amounts, value) ? "done" : "changed";
}

// Haptics are never essential: a failure is ignored.
const ignore = () => undefined;

export function playRecorded(feedback: RecordedFeedback): void {
  if (feedback === "done") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      ignore,
    );
  } else if (feedback === "exceeded") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
      ignore,
    );
  } else {
    Haptics.selectionAsync().catch(ignore);
  }
}

export function playOptionsOpened(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
}
