// Reusable pieces of the interface, styled with the tokens of the theme (ADR-0010).

import { Stack } from "expo-router";
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import Animated from "react-native-reanimated";

import { Fade, MOVE } from "./motion";
import { fontSize, radius, spacing, useColors } from "./theme";

/**
 * The buttons of a form in the header: cancel on the left and save on the right. They are native
 * buttons of the bar, so that iOS draws them with its own glass and keeps their color; a view of
 * ours inside the header loses it.
 */
export function FormHeader({
  onCancel,
  onSave,
}: {
  onCancel: () => void;
  onSave: () => void;
}) {
  const colors = useColors();
  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button
          icon="xmark"
          accessibilityLabel="Cancelar"
          tintColor={colors.text}
          onPress={onCancel}
        />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="checkmark"
          accessibilityLabel="Guardar"
          variant="prominent"
          tintColor={colors.primary}
          onPress={onSave}
        />
      </Stack.Toolbar>
    </>
  );
}

/** The main action of a screen, or a secondary one with `variant="secondary"`. */
export function Button({
  label,
  onPress,
  variant = "primary",
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
}) {
  const colors = useColors();
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: colors.primary }
          : { borderColor: colors.primary, borderWidth: 1 },
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.buttonLabel,
          { color: primary ? colors.onPrimary : colors.primary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * A titled group of controls, like the sections of an iOS form. When what it holds changes, its
 * box grows or shrinks smoothly and hides what does not fit yet, and the sections below slide
 * with it (ADR-0032): what appears or disappears inside goes in a `Fade`.
 */
export function Section({
  title,
  error,
  children,
}: {
  title: string;
  error?: string | null;
  children: ReactNode;
}) {
  const colors = useColors();
  return (
    <Animated.View style={styles.section} layout={MOVE}>
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        {title.toUpperCase()}
      </Text>
      <Animated.View
        style={[styles.sectionBody, { backgroundColor: colors.surface }]}
        layout={MOVE}
      >
        {children}
      </Animated.View>
      {error ? (
        <Fade>
          <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
        </Fade>
      ) : null}
    </Animated.View>
  );
}

/**
 * A text field to place inside a Section: its label on the left and what is typed on the
 * right, in a box with a subtle background, so that it is seen at a glance as something to
 * touch and change, even when it only shows an example. With `labelHidden` the field takes
 * the whole row and is typed from the left, for free text with spaces: iOS does not draw the
 * space at the end of a right-aligned field until another character follows it.
 */
export function Field({
  label,
  labelHidden = false,
  ...props
}: {
  label: string;
  /** The label is only read by screen readers: the placeholder says what the field is. */
  labelHidden?: boolean;
} & Omit<TextInputProps, "style" | "accessibilityLabel">) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      {labelHidden ? null : (
        <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      )}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSecondary}
        style={[
          styles.fieldInput,
          !labelHidden && [styles.fieldBox, { backgroundColor: colors.border }],
          { color: colors.text },
        ]}
        {...props}
      />
    </View>
  );
}

/** A native switch to place inside a Section, with its label on the left. */
export function SwitchRow({
  label,
  value,
  onValueChange,
}: {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        trackColor={{ true: colors.primary }}
        value={value}
        onValueChange={onValueChange}
      />
    </View>
  );
}

/** Mutually exclusive options, shown side by side. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View style={styles.segments}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segment,
              { borderColor: colors.primary },
              selected && { backgroundColor: colors.primary },
            ]}
          >
            <Text
              style={[
                styles.segmentLabel,
                { color: selected ? colors.onPrimary : colors.primary },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A round toggle with a short label, such as the initial of a weekday. */
export function ToggleChip({
  label,
  accessibilityLabel,
  selected,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: colors.primary },
        selected && { backgroundColor: colors.primary },
      ]}
    >
      <Text
        style={[
          styles.chipLabel,
          { color: selected ? colors.onPrimary : colors.primary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A round sample of a color, to choose it. Touching the chosen one takes it away. */
export function ColorSwatch({
  color,
  accessibilityLabel,
  selected,
  onPress,
}: {
  color: string;
  accessibilityLabel: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      // The chosen color is the one with a ring around it.
      style={[styles.swatch, selected && { borderColor: colors.text }]}
    >
      <View style={[styles.swatchColor, { backgroundColor: color }]} />
    </Pressable>
  );
}

/**
 * A round button that opens and closes the colors to choose from. It shows the chosen color,
 * so that it is seen without opening them, or `noColor` (a gradient) if there is none.
 */
export function ColorButton({
  color,
  noColor,
  colorName,
  expanded,
  onPress,
}: {
  color: string | null;
  noColor: string;
  colorName: string;
  expanded: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Color"
      accessibilityValue={{ text: colorName }}
      accessibilityState={{ expanded }}
      // As small as the color in a swatch, so that the row is not taller, but as easy to touch.
      hitSlop={SWATCH_INSET}
      onPress={onPress}
      style={[
        styles.swatchColor,
        color === null
          ? // The plain background, in case the gradient is not drawn, so the button is not lost.
            { backgroundColor: colors.border, backgroundImage: noColor }
          : { backgroundColor: color },
      ]}
    />
  );
}

/**
 * What a screen or a page says while it has nothing to show and, if it never had anything, how
 * to create something (RF-40, RF-58, RF-69).
 */
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  const colors = useColors();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      {hint === undefined ? null : (
        <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
          {hint}
        </Text>
      )}
    </View>
  );
}

// Wide enough for an amount or a unit such as "páginas"; longer text scrolls inside.
const FIELD_BOX_WIDTH = 120;

const SWATCH_SIZE = 44;
const SWATCH_COLOR_SIZE = 30;
/** How far the color of a swatch is from its edge, to line up other colors with it. */
export const SWATCH_INSET = (SWATCH_SIZE - SWATCH_COLOR_SIZE) / 2;

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  button: {
    alignItems: "center",
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md - spacing.xs,
  },
  buttonLabel: { fontSize: fontSize.body, fontWeight: "600" },
  section: { gap: spacing.xs + 2 },
  sectionTitle: {
    fontSize: fontSize.caption,
    paddingHorizontal: spacing.md,
  },
  sectionBody: {
    borderRadius: radius.md,
    gap: spacing.md,
    // While it grows, what has just appeared at its end is not drawn outside it.
    overflow: "hidden",
    padding: spacing.md,
  },
  error: { fontSize: fontSize.caption, paddingHorizontal: spacing.md },
  field: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  fieldLabel: { flex: 1, fontSize: fontSize.body },
  fieldInput: { flex: 1, fontSize: fontSize.body },
  // The same width for every box, so that they line up one under the other.
  fieldBox: {
    borderRadius: radius.sm,
    flex: 0,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    textAlign: "right",
    width: FIELD_BOX_WIDTH,
  },
  segments: { flexDirection: "row", gap: spacing.sm },
  segment: {
    alignItems: "center",
    borderRadius: radius.sm,
    borderWidth: 1,
    flex: 1,
    paddingVertical: spacing.sm,
  },
  segmentLabel: { fontSize: fontSize.body },
  chip: {
    alignItems: "center",
    borderRadius: radius.round,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  chipLabel: { fontSize: fontSize.body - 2, fontWeight: "600" },
  swatch: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: radius.round,
    borderWidth: 2,
    height: SWATCH_SIZE,
    justifyContent: "center",
    width: SWATCH_SIZE,
  },
  swatchColor: {
    borderRadius: radius.round,
    height: SWATCH_COLOR_SIZE,
    width: SWATCH_COLOR_SIZE,
  },
  empty: {
    alignItems: "center",
    flex: 1,
    gap: spacing.sm,
    justifyContent: "center",
    padding: spacing.xl,
  },
  emptyTitle: { fontSize: fontSize.body, textAlign: "center" },
  emptyHint: { fontSize: fontSize.caption, textAlign: "center" },
});
