// The detail of a habit in the statistics (RF-70), in a sheet from the bottom like its options
// (RF-34): its name, its completion rate in the period and a bar for each day of the week, drawn
// with plain views (ADR-0031). Its patterns (RF-71) come later.

import { StyleSheet, Text, View } from "react-native";

import type { Weekday } from "@/domain/dates";
import {
  roundedPercent,
  type CompletionRate,
  type HabitStatistics,
} from "@/domain/statistics";
import {
  WEEKDAY_INITIALS,
  WEEKDAY_NAMES,
  formatPercent,
  formatRateCount,
} from "@/shared/format";

import { Sheet, type SheetState } from "./sheet";
import { fontSize, radius, spacing, useColors } from "./theme";

const BAR_HEIGHT = 120;
const BAR_WIDTH = 28;
// A day of the week with no due days is left empty and dimmed.
const DIMMED_OPACITY = 0.4;

export function HabitStatisticsSheet({
  sheet,
  item,
}: {
  sheet: SheetState;
  /** The habit whose detail is shown, or null before any is chosen. */
  item: HabitStatistics | null;
}) {
  const colors = useColors();
  const percent = item === null ? null : roundedPercent(item.rate);
  return (
    <Sheet sheet={sheet} closeLabel="Cerrar el detalle" testID="habit-detail">
      {item === null ? null : (
        <View style={styles.content}>
          <View style={styles.header}>
            <Text
              style={[styles.name, { color: colors.text }]}
              numberOfLines={2}
            >
              {item.habit.name}
            </Text>
            <View style={styles.rate}>
              <Text style={[styles.percent, { color: colors.text }]}>
                {percent === null ? "" : formatPercent(percent)}
              </Text>
              <Text style={[styles.count, { color: colors.textSecondary }]}>
                {formatRateCount(item.rate)}
              </Text>
            </View>
          </View>
          <View style={styles.bars}>
            {item.byWeekday.map((rate, weekday) => (
              <WeekdayBar
                key={weekday}
                weekday={weekday as Weekday}
                rate={rate}
                color={
                  item.habit.color === null
                    ? colors.primary
                    : colors.tracked[item.habit.color]
                }
              />
            ))}
          </View>
        </View>
      )}
    </Sheet>
  );
}

/** The bar of a day of the week: as high as its percent, which is shown above it (RF-70). */
function WeekdayBar({
  weekday,
  rate,
  color,
}: {
  weekday: Weekday;
  rate: CompletionRate;
  color: string;
}) {
  const colors = useColors();
  const percent = roundedPercent(rate);
  const name = WEEKDAY_NAMES[weekday];
  return (
    <View
      testID={`weekday-bar-${weekday}`}
      accessible
      accessibilityLabel={
        percent === null
          ? `${name}: no tocaba ningún día`
          : `${name}: ${formatPercent(percent)}, ${formatRateCount(rate)}`
      }
      style={[styles.bar, percent === null && styles.dimmed]}
    >
      <Text style={[styles.barPercent, { color: colors.textSecondary }]}>
        {percent === null ? "" : formatPercent(percent)}
      </Text>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View
          testID={`weekday-bar-fill-${weekday}`}
          style={[
            styles.fill,
            { backgroundColor: color, height: `${percent ?? 0}%` },
          ]}
        />
      </View>
      <Text style={[styles.barLabel, { color: colors.textSecondary }]}>
        {WEEKDAY_INITIALS[weekday]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
  },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
  },
  name: { flexShrink: 1, fontSize: fontSize.title, fontWeight: "600" },
  rate: { alignItems: "flex-end" },
  percent: {
    fontSize: fontSize.title,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
  count: { fontSize: fontSize.caption, fontVariant: ["tabular-nums"] },
  bars: { flexDirection: "row", justifyContent: "space-between" },
  bar: { alignItems: "center", gap: spacing.xs },
  dimmed: { opacity: DIMMED_OPACITY },
  barPercent: { fontSize: fontSize.caption, fontVariant: ["tabular-nums"] },
  // The fill grows from the bottom of the track.
  track: {
    borderRadius: radius.sm,
    height: BAR_HEIGHT,
    justifyContent: "flex-end",
    overflow: "hidden",
    width: BAR_WIDTH,
  },
  fill: { width: "100%" },
  barLabel: { fontSize: fontSize.caption, fontWeight: "600" },
});
