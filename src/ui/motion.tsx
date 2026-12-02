// How what appears, disappears or changes place on screen moves (ADR-0032). Nothing appears or
// disappears at once: it fades in or out, and what is around it slides to its new place, so
// that every change is seen without making the user wait for it. Every duration and curve
// lives here, so that their feel can be tuned after trying them on the iPhone. With Reduce
// Motion on, iOS skips them all.
//
// They are layout animations of Reanimated, which only run on changes: a screen that opens
// shows its content as it is, without them (see `MotionScope`).

import type { ReactElement, ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  LinearTransition,
} from "react-native-reanimated";

// Brief, so that the app feels quick and never makes the user wait for a change to end.
const MOVE_DURATION = 250;
const APPEAR_DURATION = 200;
const DISAPPEAR_DURATION = 150;

// The curve of iOS: quick at first and gentle at the end.
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

/** How a view slides to its new place, and changes its size, when what is around it changes. */
export const MOVE = LinearTransition.duration(MOVE_DURATION).easing(EASE);

/** How a view that appears fades in. */
export const APPEAR = FadeIn.duration(APPEAR_DURATION).easing(EASE);

/** How long a view takes to dim or to brighten again, as a CSS transition of its opacity. */
export const DIM_DURATION = APPEAR_DURATION;

/** How a view that disappears fades out. */
export const DISAPPEAR = FadeOut.duration(DISAPPEAR_DURATION).easing(EASE);

/**
 * A view that fades in when it appears, fades out when it disappears and slides to its new
 * place when what is above it changes. For what a screen shows or hides as the user acts.
 */
export function Fade({
  testID,
  style,
  children,
}: {
  testID?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <Animated.View
      testID={testID}
      style={style}
      entering={APPEAR}
      exiting={DISAPPEAR}
      layout={MOVE}
    >
      {children}
    </Animated.View>
  );
}

/**
 * The root of a screen, or of a part of it that comes and goes as a whole: its content does
 * not fade in when it opens, nor out when it closes. Only what changes while it is shown moves.
 * It takes a single view, whose ref it needs.
 */
export function MotionScope({ children }: { children: ReactElement }) {
  return (
    <LayoutAnimationConfig skipEntering skipExiting>
      {children}
    </LayoutAnimationConfig>
  );
}
