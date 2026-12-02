// The sections shared by the forms of a habit (RF-06), a weekly goal (RF-42) and a long-term
// goal (RF-55): the name with its color, and the type with its amounts.

import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { fitsMaxAmount } from "@/domain/amounts";
import { type HabitError } from "@/domain/habits";
import {
  TRACKED_COLORS,
  MAX_NAME_LENGTH,
  MAX_UNIT_LENGTH,
  limitedText,
  type HabitType,
  type TrackedColor,
  type TrackedType,
} from "@/domain/tracked";

import {
  ColorButton,
  ColorSwatch,
  Field,
  SWATCH_INSET,
  Section,
  SegmentedControl,
} from "./components";
import { TRACKED_COLOR_NAMES } from "@/shared/format";
import type { AmountValues } from "./amounts-form";
import { fieldOf, type HabitFormField } from "./habit-form";
import { HABIT_ERROR_MESSAGES } from "./messages";
import { spacing, useColors } from "./theme";

interface TypeOption<Type extends HabitType> {
  readonly value: Type;
  readonly label: string;
}

/** The types of a weekly goal or a long-term goal (RF-42, RF-55). */
export const GOAL_TYPE_OPTIONS: readonly TypeOption<TrackedType>[] = [
  { value: "boolean", label: "Sí o no" },
  { value: "quantitative", label: "Cantidad" },
];

/** The types of a habit, which can also be a limit habit (RF-06, RF-64). */
export const HABIT_TYPE_OPTIONS: readonly TypeOption<HabitType>[] = [
  ...GOAL_TYPE_OPTIONS,
  { value: "limit", label: "Límite" },
];

// The colors are shown in rows, like the days of the week.
const COLORS_PER_ROW = 6;
const COLOR_ROWS: readonly (readonly TrackedColor[])[] = [
  TRACKED_COLORS.slice(0, COLORS_PER_ROW),
  TRACKED_COLORS.slice(COLORS_PER_ROW),
];

/** The first message for each field, if it has errors. */
export function messagesByField(
  errors: readonly HabitError[],
): Partial<Record<HabitFormField, string>> {
  const messages: Partial<Record<HabitFormField, string>> = {};
  for (const error of errors) {
    messages[fieldOf(error)] ??= HABIT_ERROR_MESSAGES[error];
  }
  return messages;
}

/**
 * The name, with a button on its right that opens the colors (RF-06). Choosing one closes
 * them, and the button shows it, so the color is seen without opening them again.
 */
export function NameSection({
  title,
  error,
  name,
  color,
  autoFocus,
  onNameChange,
  onColorChange,
}: {
  title: string;
  error?: string;
  name: string;
  color: TrackedColor | null;
  autoFocus: boolean;
  onNameChange: (name: string) => void;
  onColorChange: (color: TrackedColor | null) => void;
}) {
  const colors = useColors();
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <Section title={title} error={error}>
      <View>
        <View style={styles.nameRow}>
          <View style={styles.name}>
            <Field
              label="Nombre"
              labelHidden
              placeholder="Nombre"
              value={name}
              // Not `maxLength`: it counts an emoji as two characters, and the rule as one.
              onChangeText={(text) =>
                onNameChange(limitedText(text, MAX_NAME_LENGTH))
              }
              autoFocus={autoFocus}
              // Typing again, the colors would stay open under the keyboard.
              onFocus={() => setPaletteOpen(false)}
              returnKeyType="done"
            />
          </View>
          <View style={styles.colorButton}>
            <ColorButton
              color={color === null ? null : colors.tracked[color]}
              noColor={paletteGradient(colors.tracked)}
              colorName={
                color === null ? "Ninguno" : TRACKED_COLOR_NAMES[color]
              }
              expanded={paletteOpen}
              onPress={() => {
                // The keyboard would cover the colors.
                if (!paletteOpen) Keyboard.dismiss();
                setPaletteOpen(!paletteOpen);
              }}
            />
          </View>
        </View>
        <ColorPalette
          open={paletteOpen}
          value={color}
          onChange={(chosen) => {
            onColorChange(chosen);
            setPaletteOpen(false);
          }}
        />
      </View>
    </Section>
  );
}

/** The colors of the palette blended, but gray, which would only dull them. */
function paletteGradient(tracked: Readonly<Record<TrackedColor, string>>) {
  const stops = TRACKED_COLORS.filter((color) => color !== "gray").map(
    (color) => tracked[color],
  );
  return `linear-gradient(135deg, ${stops.join(", ")})`;
}

/** The colors to choose from, unfolding under the name. Hidden, they cannot be touched or read. */
function ColorPalette({
  open,
  value,
  onChange,
}: {
  open: boolean;
  value: TrackedColor | null;
  onChange: (color: TrackedColor | null) => void;
}) {
  const colors = useColors();
  const contentHeight = useSharedValue(0);
  const shown = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    shown.set(withTiming(open ? 1 : 0, { duration: PALETTE_DURATION }));
  }, [open, shown]);

  const style = useAnimatedStyle(() => ({
    height: shown.get() * contentHeight.get(),
    opacity: shown.get(),
  }));

  return (
    <Animated.View
      style={[styles.palette, style]}
      pointerEvents={open ? "auto" : "none"}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
    >
      <View
        style={styles.colors}
        onLayout={(event) => contentHeight.set(event.nativeEvent.layout.height)}
      >
        {COLOR_ROWS.map((row) => (
          <View key={row[0]} style={styles.colorRow}>
            {row.map((color) => (
              <ColorSwatch
                key={color}
                color={colors.tracked[color]}
                accessibilityLabel={TRACKED_COLOR_NAMES[color]}
                selected={value === color}
                // Touching the chosen color takes it away (RF-06).
                onPress={() => onChange(value === color ? null : color)}
              />
            ))}
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

/**
 * The type and the amounts. The type cannot change once created, so when `editing` only the
 * amounts are shown, if it has any.
 */
export function AmountsSection<Type extends HabitType>({
  editing,
  typeOptions,
  values,
  error,
  targetPlaceholder,
  unitPlaceholder,
  onChange,
}: {
  editing: boolean;
  typeOptions: readonly TypeOption<Type>[];
  values: AmountValues<Type>;
  error?: string;
  targetPlaceholder: string;
  unitPlaceholder: string;
  onChange: (changes: Partial<AmountValues<Type>>) => void;
}) {
  const withAmounts = values.type !== "boolean";
  // In a limit habit the target is what must not be exceeded (RF-64).
  const targetLabel = values.type === "limit" ? "Límite" : "Cantidad";

  // Touching an amount selects it, so that what is typed replaces it: a target of 2 becomes
  // 3, not 23.
  const amounts = withAmounts ? (
    <>
      <Field
        label={targetLabel}
        placeholder={targetPlaceholder}
        keyboardType="decimal-pad"
        selectTextOnFocus
        value={values.target}
        onChangeText={(target) => {
          // Shorter always goes through: an older amount above the maximum can be corrected.
          if (fitsMaxAmount(target) || target.length < values.target.length) {
            onChange({ target });
          }
        }}
      />
      <Field
        label="Unidad"
        placeholder={unitPlaceholder}
        selectTextOnFocus
        value={values.unit}
        onChangeText={(unit) =>
          onChange({ unit: limitedText(unit, MAX_UNIT_LENGTH) })
        }
      />
      <Field
        label="Incremento"
        keyboardType="decimal-pad"
        selectTextOnFocus
        value={values.increment}
        onChangeText={(increment) => {
          if (
            fitsMaxAmount(increment) ||
            increment.length < values.increment.length
          ) {
            onChange({ increment });
          }
        }}
      />
    </>
  ) : null;

  if (editing) {
    return withAmounts ? (
      <Section title={targetLabel} error={error}>
        {amounts}
      </Section>
    ) : null;
  }
  return (
    <Section title="Tipo" error={error}>
      <SegmentedControl
        options={typeOptions}
        value={values.type}
        onChange={(type) => onChange({ type })}
      />
      {amounts}
    </Section>
  );
}

const PALETTE_DURATION = 200;

const styles = StyleSheet.create({
  nameRow: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  name: { flex: 1 },
  // The button lines up with the last column of colors.
  colorButton: { marginRight: SWATCH_INSET },
  palette: { overflow: "hidden" },
  // Above the colors, the same space as between the rows of a section.
  colors: { gap: spacing.xs, paddingTop: spacing.md },
  colorRow: { flexDirection: "row", justifyContent: "space-between" },
});
