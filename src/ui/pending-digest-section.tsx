// The settings of the pending digest (RF-37): whether it is on and at what time. The choice is
// of the device, so it is saved there and applied at once: the digest of today already follows
// the new time if it is still to come.

import DateTimePicker from "@react-native-community/datetimepicker";
import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";

import type { PendingDigestSettings } from "@/domain/digests";
import { localTimeOf } from "@/domain/times";
import {
  readPendingDigestSettings,
  savePendingDigestSettings,
} from "@/notifications/pending-digest-store";
import { refreshReminders } from "@/notifications/reminders";

import { Section, SwitchRow } from "./components";
import { useDatabase } from "./database";
import { Fade } from "./motion";
import { dateAt } from "./picker-time";
import { fontSize, spacing, useColors } from "./theme";

const DISABLED_LINE =
  "No recibirás el aviso de lo que te queda por hacer o apuntar.";
const SAVE_ERROR = "No se ha podido guardar el cambio. Inténtalo de nuevo.";

export function PendingDigestSection() {
  const colors = useColors();
  const db = useDatabase();
  // Null until it is read, so that the switch does not jump from the default to the choice.
  const [settings, setSettings] = useState<PendingDigestSettings | null>(null);
  // What the device has saved: a change that cannot be saved goes back to it, even if another
  // change was made meanwhile.
  const saved = useRef<PendingDigestSettings | null>(null);

  useEffect(() => {
    let active = true;
    void readPendingDigestSettings().then((read) => {
      if (!active) return;
      saved.current = read;
      setSettings(read);
    });
    return () => {
      active = false;
    };
  }, []);

  if (settings === null) return null;
  // It is read after the screen opens: it fades in, and what is below slides down (ADR-0032).

  const change = async (next: PendingDigestSettings) => {
    setSettings(next);
    try {
      await savePendingDigestSettings(next);
      saved.current = next;
    } catch (error) {
      console.warn("The pending digest settings could not be saved.", error);
      setSettings(saved.current);
      Alert.alert("Aviso de pendientes", SAVE_ERROR);
      return;
    }
    await refreshReminders(db);
  };

  return (
    <Fade>
      <Section title="Avisos">
        <SwitchRow
          label="Aviso de pendientes"
          value={settings.enabled}
          onValueChange={(enabled) => void change({ ...settings, enabled })}
        />
        {settings.enabled ? (
          <Fade style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>Hora</Text>
            <DateTimePicker
              testID="pending-digest-time"
              mode="time"
              display="compact"
              locale="es-ES"
              value={dateAt(settings.time)}
              onValueChange={(_event, date) => {
                const time = localTimeOf(date);
                if (time !== settings.time) void change({ ...settings, time });
              }}
            />
          </Fade>
        ) : (
          <Fade>
            <Text style={[styles.disabled, { color: colors.textSecondary }]}>
              {DISABLED_LINE}
            </Text>
          </Fade>
        )}
      </Section>
    </Fade>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  label: { flex: 1, fontSize: fontSize.body },
  disabled: { fontSize: fontSize.caption },
});
