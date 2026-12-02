// The form of a habit, shared by the screens that create one (RF-06) and edit one (RF-08).
// It holds what the user types and shows the errors; each screen decides how to save it.

import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { LocalDate, Weekday } from "@/domain/dates";
import type { HabitError } from "@/domain/habits";
import { isScheduledOn } from "@/domain/schedule";
import { localTime, localTimeOf, type LocalTime } from "@/domain/times";
import { refreshReminders } from "@/notifications/reminders";
import { today } from "@/shared/clock";
import { syncSoon } from "@/sync/app-sync";

import {
  Button,
  FormHeader,
  Section,
  SwitchRow,
  ToggleChip,
} from "./components";
import { useDatabase } from "./database";
import { AmountsSection, NameSection, messagesByField } from "./form-sections";
import { WEEKDAY_INITIALS, WEEKDAY_NAMES } from "@/shared/format";
import {
  addReminderTime,
  oneOffNote,
  startNote,
  withPickedTime,
  type HabitFormValues,
} from "./habit-form";
import { REMINDER_ERROR_MESSAGES } from "./messages";
import { Fade, MotionScope } from "./motion";
import { dateAt } from "./picker-time";
import { warnIfRemindersNotAllowed } from "./reminders";
import { fontSize, spacing, useColors } from "./theme";
import { hasFormChanges, useDiscardGuard } from "./use-discard-guard";
import { useRevealEnd } from "./use-reveal-end";

const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6];

// The time the reminder picker starts at.
const DEFAULT_REMINDER_TIME = localTime("09:00");

export function HabitFormScreen({
  initialValues,
  startsOn,
  editing = false,
  note,
  onSubmit,
}: {
  initialValues: HabitFormValues;
  /** The day the habit starts: the only day of a one-off habit (RF-06). */
  startsOn: LocalDate;
  /** A discreet line above the form of a habit being edited. */
  note?: string;
  /**
   * Editing a habit that already exists: neither its type nor its repetition can change (RF-06).
   */
  editing?: boolean;
  /** Saves the habit. Returns the errors that reject it: none if it was saved. */
  onSubmit: (values: HabitFormValues) => Promise<readonly HabitError[]>;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useDatabase();
  const [values, setValues] = useState<HabitFormValues>(initialValues);
  const [errors, setErrors] = useState<readonly HabitError[]>([]);
  const [pickedTime, setPickedTime] = useState<LocalTime | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { scrollProps, revealEnd, onPickerLayout } = useRevealEnd();

  const messages = messagesByField(errors);
  const topNote = editing
    ? note
    : startNote(values.recurring, startsOn, today());
  // A limit habit has no reminders: the form does not offer them (RF-22).
  const withReminders = values.type !== "limit";
  // An open picker counts: saving would add its time (RF-22). Not once it is hidden.
  const picking = withReminders && pickedTime !== null;
  const closeSaved = useDiscardGuard(
    picking || hasFormChanges(values, initialValues),
  );

  const update = (changes: Partial<HabitFormValues>) =>
    setValues((current) => ({ ...current, ...changes }));

  const toggleDay = (weekday: Weekday) =>
    update({ scheduledDays: values.scheduledDays ^ (1 << weekday) });

  const confirmReminder = () => {
    if (pickedTime === null) return;
    const result = addReminderTime(values.reminderTimes, pickedTime);
    if (!result.ok) {
      setReminderError(REMINDER_ERROR_MESSAGES[result.errors[0]]);
      return;
    }
    update({ reminderTimes: result.value });
    setPickedTime(null);
    setReminderError(null);
  };

  // The picker opens at the bottom of the form, below the screen: the form scrolls down to show
  // it whole, with its buttons. The keyboard, if open, would hide it.
  const openPicker = () => {
    Keyboard.dismiss();
    revealEnd();
    setPickedTime(DEFAULT_REMINDER_TIME);
  };

  const removeReminder = (time: LocalTime) =>
    update({ reminderTimes: values.reminderTimes.filter((t) => t !== time) });

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      // Times added before choosing the limit type are not saved, nor warned about.
      const submitted = withReminders
        ? withPickedTime(values, pickedTime)
        : { ...values, reminderTimes: [] };
      const rejected = await onSubmit(submitted);
      setErrors(rejected);
      if (rejected.length > 0) return;
      if (submitted.reminderTimes.length > 0) await warnIfRemindersNotAllowed();
      void refreshReminders(db);
      syncSoon(db);
      closeSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <MotionScope>
      <ScrollView
        {...scrollProps}
        testID="habit-form"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        // The end of the form clears the home indicator, so that the last buttons, which the
        // form scrolls to, are not against the edge of the screen.
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.md },
        ]}
      >
        <FormHeader onCancel={() => router.back()} onSave={save} />

        {topNote ? (
          <Fade>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {topNote}
            </Text>
          </Fade>
        ) : null}

        <NameSection
          title="Hábito"
          error={messages.name}
          name={values.name}
          color={values.color}
          autoFocus={!editing}
          onNameChange={(name) => update({ name })}
          onColorChange={(color) => update({ color })}
        />

        <AmountsSection
          editing={editing}
          values={values}
          error={messages.amounts}
          targetPlaceholder="2"
          unitPlaceholder="litros"
          onChange={update}
        />

        <Section
          title="Días"
          // A one-off habit has no days to choose: their error no longer applies.
          error={values.recurring ? messages.scheduledDays : undefined}
        >
          {editing ? null : (
            <SwitchRow
              label="Repetir cada semana"
              value={values.recurring}
              onValueChange={(recurring) => update({ recurring })}
            />
          )}
          {/* The days and the note of a one-off habit fade into each other (ADR-0032). */}
          {values.recurring ? (
            <Fade style={styles.days}>
              {WEEKDAYS.map((weekday) => (
                <ToggleChip
                  key={weekday}
                  label={WEEKDAY_INITIALS[weekday]}
                  accessibilityLabel={WEEKDAY_NAMES[weekday]}
                  selected={isScheduledOn(values.scheduledDays, weekday)}
                  onPress={() => toggleDay(weekday)}
                />
              ))}
            </Fade>
          ) : (
            <Fade>
              <Text style={[styles.oneOff, { color: colors.textSecondary }]}>
                {oneOffNote(startsOn, today())}
              </Text>
            </Fade>
          )}
        </Section>

        {/* Choosing the limit type, or leaving it, fades them out or in (ADR-0032). */}
        {withReminders ? (
          <Fade>
            <Section title="Recordatorios" error={reminderError}>
              {values.reminderTimes.map((time) => (
                <Fade key={time} style={styles.reminder}>
                  <Text style={[styles.reminderTime, { color: colors.text }]}>
                    {time}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar el recordatorio de las ${time}`}
                    hitSlop={spacing.sm}
                    onPress={() => removeReminder(time)}
                  >
                    <Text style={[styles.remove, { color: colors.danger }]}>
                      Quitar
                    </Text>
                  </Pressable>
                </Fade>
              ))}
              {pickedTime === null ? (
                <Fade>
                  <Button
                    label="Añadir recordatorio"
                    variant="secondary"
                    onPress={openPicker}
                  />
                </Fade>
              ) : (
                <Fade style={styles.picker}>
                  <DateTimePicker
                    testID="reminder-picker"
                    mode="time"
                    display="spinner"
                    locale="es-ES"
                    value={dateAt(pickedTime)}
                    onLayout={onPickerLayout}
                    onValueChange={(_event, date) =>
                      setPickedTime(localTimeOf(date))
                    }
                  />
                  <View style={styles.pickerActions}>
                    <Button
                      label="Descartar"
                      variant="secondary"
                      onPress={() => {
                        setPickedTime(null);
                        setReminderError(null);
                      }}
                    />
                    <Button label="Añadir" onPress={confirmReminder} />
                  </View>
                </Fade>
              )}
            </Section>
          </Fade>
        ) : null}
      </ScrollView>
    </MotionScope>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, padding: spacing.md },
  note: { fontSize: fontSize.caption, paddingHorizontal: spacing.md },
  days: { flexDirection: "row", justifyContent: "space-between" },
  oneOff: { fontSize: fontSize.caption },
  reminder: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  // The same space as between the rows of a section.
  picker: { gap: spacing.md },
  reminderTime: { fontSize: fontSize.body, fontVariant: ["tabular-nums"] },
  remove: { fontSize: fontSize.body },
  pickerActions: {
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "flex-end",
  },
});
