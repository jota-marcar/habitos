// The statistics (RF-66 to RF-70): how much the habits are done. At the top, the period
// (RF-68); under it, the completion rate of every habit, the colors to see only the habits of
// one and the list of the habits, from the lowest rate to the highest (RF-69). Touching a habit
// opens its detail from the bottom (RF-70). The patterns (RF-71) come later.

import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  PERIODS,
  roundedPercent,
  type HabitStatistics,
  type Period,
  type Statistics,
} from "@/domain/statistics";
import type { TrackedColor } from "@/domain/tracked";
import {
  TRACKED_COLOR_NAMES,
  formatPercent,
  formatRateCount,
} from "@/shared/format";
import { ColorSwatch, EmptyState, SegmentedControl } from "@/ui/components";
import { HabitStatisticsSheet } from "@/ui/habit-statistics-sheet";
import { Fade, MotionScope } from "@/ui/motion";
import { PROGRESS_DOT_SIZE } from "@/ui/progress-dot";
import { useSheet } from "@/ui/sheet";
import { fontSize, radius, spacing, useColors } from "@/ui/theme";
import { useStatistics } from "@/ui/use-statistics";

const PERIOD_LABELS: Readonly<Record<Period, string>> = {
  last30: "30 días",
  last90: "90 días",
  all: "Todo",
};

const PERIOD_OPTIONS = PERIODS.map((period) => ({
  value: period,
  label: PERIOD_LABELS[period],
}));

export default function StatisticsScreen() {
  const colors = useColors();
  // They always open with the last 30 days (RF-68).
  const [period, setPeriod] = useState<Period>("last30");
  const [color, setColor] = useState<TrackedColor | null>(null);
  const { statistics, hasAnyHabit } = useStatistics(period, color);
  const detail = useSheet();
  const [held, setHeld] = useState<HabitStatistics | null>(null);

  // A color that no longer has habits in the period goes back to all of them (RF-69), and stays
  // so if the period changes again. It is adjusted while rendering, as React advises for state
  // that follows from other state, so no frame shows the color that went away.
  if (statistics !== null && statistics.color !== color) {
    setColor(statistics.color);
  }

  if (statistics === null) return <View style={styles.screen} />;
  if (!hasAnyHabit) {
    return (
      <EmptyState
        title="Todavía no tienes hábitos."
        hint="Para crear uno, vuelve a la pantalla principal y desliza desde abajo."
      />
    );
  }

  const open = (item: HabitStatistics) => {
    setHeld(item);
    detail.open();
  };

  // Changing the period or the color, what changes fades and slides into place (ADR-0032).
  return (
    <MotionScope>
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <SegmentedControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={setPeriod}
          />
          <OverallRate statistics={statistics} />
          <ColorRow
            statistics={statistics}
            // Touching the chosen color goes back to every habit, as in the form (RF-06).
            onPress={(chosen) =>
              setColor(statistics.color === chosen ? null : chosen)
            }
          />
          <HabitList habits={statistics.habits} onPress={open} />
        </ScrollView>
        <HabitStatisticsSheet
          sheet={detail}
          // As it is now, in case the data changed while it is open.
          item={
            held === null
              ? null
              : (statistics.habits.find((h) => h.habit.id === held.habit.id) ??
                held)
          }
        />
      </View>
    </MotionScope>
  );
}

/** The completion rate of the habits shown, large, with the times it is based on (RF-67). */
function OverallRate({ statistics }: { statistics: Statistics }) {
  const colors = useColors();
  const percent = roundedPercent(statistics.rate);
  if (percent === null) {
    return (
      <Fade key="no-days">
        <Text style={[styles.noDays, { color: colors.textSecondary }]}>
          Aún no hay días terminados.
        </Text>
      </Fade>
    );
  }
  return (
    <Fade key="rate">
      <View
        testID="overall-rate"
        accessible
        accessibilityLabel={`${formatPercent(percent)}, ${formatRateCount(statistics.rate)}`}
        style={styles.overall}
      >
        <Text style={[styles.overallPercent, { color: colors.text }]}>
          {formatPercent(percent)}
        </Text>
        <Text style={[styles.overallCount, { color: colors.textSecondary }]}>
          {formatRateCount(statistics.rate)}
        </Text>
      </View>
    </Fade>
  );
}

/** The colors of the habits that count, to see only those of one. None if no habit has one. */
function ColorRow({
  statistics,
  onPress,
}: {
  statistics: Statistics;
  onPress: (color: TrackedColor) => void;
}) {
  const colors = useColors();
  if (statistics.colors.length === 0) return null;
  return (
    <Fade style={styles.colors}>
      {statistics.colors.map((color) => (
        <Fade key={color}>
          <ColorSwatch
            color={colors.tracked[color]}
            accessibilityLabel={TRACKED_COLOR_NAMES[color]}
            selected={statistics.color === color}
            onPress={() => onPress(color)}
          />
        </Fade>
      ))}
    </Fade>
  );
}

/** The habits that count, each with its color and its rate (RF-69). */
function HabitList({
  habits,
  onPress,
}: {
  habits: readonly HabitStatistics[];
  onPress: (item: HabitStatistics) => void;
}) {
  const colors = useColors();
  if (habits.length === 0) return null;
  // The dots only appear on a list with some habit that has a color, as in the day (RF-13).
  const showColor = habits.some(({ habit }) => habit.color !== null);
  return (
    <Fade style={[styles.list, { backgroundColor: colors.surface }]}>
      {habits.map((item) => {
        const { habit, rate } = item;
        const percent = roundedPercent(rate);
        // A habit that comes or goes fades, and the others slide to their place.
        return (
          <Fade key={habit.id}>
            <Pressable
              testID={`statistics-habit-${habit.id}`}
              accessibilityRole="button"
              accessibilityLabel={habit.name}
              accessibilityValue={{
                text: `${percent === null ? "" : formatPercent(percent)}, ${formatRateCount(rate)}`,
              }}
              onPress={() => onPress(item)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              {showColor ? (
                <View
                  style={[
                    styles.dot,
                    habit.color !== null && {
                      backgroundColor: colors.tracked[habit.color],
                    },
                  ]}
                />
              ) : null}
              <Text
                style={[styles.name, { color: colors.text }]}
                numberOfLines={1}
              >
                {habit.name}
              </Text>
              {habit.archivedOn === null ? null : (
                <Text
                  style={[styles.archived, { color: colors.textSecondary }]}
                >
                  archivado
                </Text>
              )}
              <Text style={[styles.percent, { color: colors.text }]}>
                {percent === null ? "" : formatPercent(percent)}
              </Text>
            </Pressable>
          </Fade>
        );
      })}
    </Fade>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.lg, padding: spacing.md },
  noDays: {
    fontSize: fontSize.body,
    paddingVertical: spacing.xl,
    textAlign: "center",
  },
  overall: { alignItems: "center", gap: spacing.xs },
  overallPercent: {
    fontSize: fontSize.display,
    fontVariant: ["tabular-nums"],
    fontWeight: "700",
  },
  overallCount: { fontSize: fontSize.caption, fontVariant: ["tabular-nums"] },
  colors: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  // While it grows, a habit that has just appeared at its end is not drawn outside it.
  list: {
    borderRadius: radius.md,
    overflow: "hidden",
    paddingVertical: spacing.xs,
  },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md - spacing.xs,
  },
  pressed: { opacity: 0.6 },
  dot: {
    borderRadius: radius.round,
    height: PROGRESS_DOT_SIZE,
    width: PROGRESS_DOT_SIZE,
  },
  name: { flexShrink: 1, fontSize: fontSize.list },
  archived: { fontSize: fontSize.caption },
  percent: {
    flexGrow: 1,
    fontSize: fontSize.list,
    fontVariant: ["tabular-nums"],
    textAlign: "right",
  },
});
