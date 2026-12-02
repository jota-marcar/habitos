// The list of a page of the main screen: the habits of a day (RF-12), the goals of a week (RF-46)
// or the long-term goals in progress (RF-58). What is pending sits at the top and what is done at the bottom, with the free space
// between them and a thin line over the done group. An item that was done or undone slides to its group, after a pause in the taps.

import { useEffect, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { progressOf } from "@/domain/day";
import type { Amounts, TrackedType, TrackedColor } from "@/domain/tracked";
import type { DayGroups } from "@/domain/order";

import { formatTrackedProgress } from "@/shared/format";
import { PROGRESS_DOT_SIZE, ProgressDot } from "./progress-dot";
import { fontSize, spacing, useColors } from "./theme";
import { SETTLE_DELAY_MS } from "./use-tracked-page";
import { APPEAR, DISAPPEAR, MotionScope } from "./motion";

// A done item is dimmed (RF-13), gradually during the pause before it moves to its group
// (RF-12). With Reduce Motion on, it changes at once.
const DONE_OPACITY = 0.4;

// How an item slides to its group, and the others make room for it (RF-12). It is brief, and
// with Reduce Motion on, iOS skips it.
const MOVE = LinearTransition.duration(350).easing(Easing.inOut(Easing.quad));

// Between the dot and the name.
const LABEL_GAP = spacing.sm + 2;

// The least space between the two groups, when they fill the box and it scrolls (RF-12).
const GROUP_GAP = spacing.xl;

/** What a row shows of a habit or a goal. */
export interface TrackedItem {
  readonly id: string;
  readonly name: string;
  readonly type: TrackedType;
  readonly color: TrackedColor | null;
  readonly amounts: Amounts;
  readonly value: number;
  readonly done: boolean;
  /** A second line under the name, smaller: what is left of a long-term goal (RF-58). */
  readonly detail?: string;
}

function TrackedRow({
  item,
  rowPrefix,
  showColor,
  onPress,
  onLongPress,
}: {
  item: TrackedItem;
  /** The start of the test id of the row. */
  rowPrefix: string;
  /** Whether the rows of the list have a dot with their color and progress (RF-13). */
  showColor: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const colors = useColors();
  const { id, name, type, color, amounts, value, done, detail } = item;
  const boolean = type === "boolean";
  const progress = formatTrackedProgress(type, value, amounts);

  const targetOpacity = done ? DONE_OPACITY : 1;
  const opacity = useSharedValue(targetOpacity);
  useEffect(() => {
    opacity.set(withTiming(targetOpacity, { duration: SETTLE_DELAY_MS }));
  }, [opacity, targetOpacity]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View testID={`fade-${id}`} style={fadeStyle}>
      <Pressable
        testID={`${rowPrefix}-${id}`}
        accessibilityRole={boolean ? "checkbox" : "button"}
        accessibilityState={boolean ? { checked: done } : undefined}
        accessibilityLabel={detail === undefined ? name : `${name}, ${detail}`}
        accessibilityValue={progress === null ? undefined : { text: progress }}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.labelLines}>
          <View style={styles.label}>
            {/* An item without a color leaves the room of the dot empty, so that the names line up. */}
            {!showColor ? null : color === null ? (
              <View testID={`no-color-${id}`} style={styles.noDot} />
            ) : (
              <ProgressDot
                testID={`color-dot-${id}`}
                color={colors.tracked[color]}
                progress={progressOf(type, amounts, value)}
              />
            )}
            <Text
              style={[styles.name, { color: colors.text }]}
              numberOfLines={2}
            >
              {name}
            </Text>
          </View>
          {/* Under the name, lined up with it and not with the dot. */}
          {detail === undefined ? null : (
            <Text
              testID={`detail-${id}`}
              style={[
                styles.detail,
                showColor && styles.detailAfterDot,
                { color: colors.textSecondary },
              ]}
            >
              {detail}
            </Text>
          )}
        </View>
        {progress === null ? null : (
          <Text style={[styles.progress, { color: colors.textSecondary }]}>
            {progress}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

function Separator() {
  const colors = useColors();
  return (
    <View style={[styles.separator, { backgroundColor: colors.border }]} />
  );
}

// The line over the done group, across the whole row, so that it reads apart from the lines
// between the rows when the groups meet (RF-12). It is a view of its own, and not part of the
// first done row, so that it stays at the edge of the group while a row slides past it.
function GroupLine({ testID }: { testID: string }) {
  const colors = useColors();
  return (
    <Animated.View
      testID={testID}
      entering={APPEAR}
      exiting={DISAPPEAR}
      layout={MOVE}
      style={[styles.groupLine, { backgroundColor: colors.border }]}
    />
  );
}

export type ListScrollProps = Pick<
  ComponentProps<typeof ScrollView>,
  "simultaneousWith" | "onScroll"
>;

export function TrackedList<T>({
  testID,
  rowPrefix,
  groups,
  itemOf,
  onPress,
  onLongPress,
  simultaneousWith,
  onScroll,
}: {
  testID: string;
  rowPrefix: string;
  groups: DayGroups<T>;
  itemOf: (entry: T) => TrackedItem;
  onPress: (entry: T) => void;
  onLongPress: (entry: T) => void;
} & ListScrollProps) {
  // The dots only appear on a list with some item that has a color (RF-13).
  const showColor = [...groups.pending, ...groups.done].some(
    (entry) => itemOf(entry).color !== null,
  );

  // A row with the line that separates it from the one above, unless it is the first of its
  // group. The two groups are in the same container, so that a row that changes group keeps
  // its view and slides from one place to the other.
  const renderRow = (entry: T, index: number) => {
    const item = itemOf(entry);
    return (
      // One that is archived or deleted fades out, and one that is created fades in, while the
      // others make room (ADR-0032).
      <Animated.View
        key={item.id}
        entering={APPEAR}
        exiting={DISAPPEAR}
        layout={MOVE}
      >
        {index === 0 ? null : <Separator />}
        <TrackedRow
          item={item}
          rowPrefix={rowPrefix}
          showColor={showColor}
          onPress={() => onPress(entry)}
          onLongPress={() => onLongPress(entry)}
        />
      </Animated.View>
    );
  };

  // A list that opens shows its rows as they are: only what changes later fades.
  return (
    <MotionScope>
      <ScrollView
        testID={testID}
        // The drag that opens the calendar goes along with the scroll of the list.
        simultaneousWith={simultaneousWith}
        // A list that fits does not move, so pulling it down only brings the calendar.
        alwaysBounceVertical={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        // The list fills the box, and the gap between the groups takes the space left, which
        // pushes the done group to the bottom.
        contentContainerStyle={styles.groups}
      >
        {/* A single list: with one per group, a row that changes group would be a new view,
          which appears in its place instead of sliding there. */}
        {[
          ...groups.pending.map(renderRow),
          <View key="gap" testID={`${testID}-gap`} style={styles.groupGap} />,
          // Only with something above to separate the done group from.
          groups.pending.length > 0 && groups.done.length > 0 ? (
            <GroupLine key="group-line" testID={`${testID}-group-line`} />
          ) : null,
          ...groups.done.map(renderRow),
        ]}
      </ScrollView>
    </MotionScope>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - spacing.xs,
  },
  pressed: { opacity: 0.6 },
  labelLines: { flexShrink: 1, gap: 2 },
  label: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: LABEL_GAP,
  },
  detail: { fontSize: fontSize.caption },
  detailAfterDot: { marginLeft: PROGRESS_DOT_SIZE + LABEL_GAP },
  noDot: { height: PROGRESS_DOT_SIZE, width: PROGRESS_DOT_SIZE },
  name: { flexShrink: 1, fontSize: fontSize.list },
  progress: { fontSize: fontSize.list, fontVariant: ["tabular-nums"] },
  groups: { flexGrow: 1 },
  groupGap: { flexGrow: 1, minHeight: GROUP_GAP },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: spacing.md,
  },
  groupLine: { height: StyleSheet.hairlineWidth },
});
