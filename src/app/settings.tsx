// The settings (RF-32): the pending digest (RF-37) and the options of the account, signing out
// (RF-03) and deleting the account (RF-04). At the end, the version of the app that is running
// (RF-54).

import type { User } from "@supabase/supabase-js";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import {
  deleteAccount,
  usesApple,
  type DeleteAccountOutcome,
} from "@/auth/delete-account";
import { signOut } from "@/auth/sign-out";
import { hasPendingChanges } from "@/data/account-data";
import { syncNow } from "@/sync/app-sync";
import { APP_VERSION } from "@/shared/app-version";
import { Section } from "@/ui/components";
import { MOVE, MotionScope } from "@/ui/motion";
import { useDatabase } from "@/ui/database";
import { PendingDigestSection } from "@/ui/pending-digest-section";
import { useSession } from "@/ui/session";
import { SheetOption } from "@/ui/sheet";
import { SyncStatusLine } from "@/ui/sync-status";
import { fontSize, spacing, useColors } from "@/ui/theme";

const PROVIDER_NAMES: Readonly<Record<string, string>> = {
  apple: "Apple",
  google: "Google",
};

const SIGN_OUT_ERROR = "No se ha podido cerrar la sesión. Inténtalo de nuevo.";

const DELETE_ACCOUNT_WARNING =
  "Se borrarán para siempre todos tus hábitos y su historial, en tu cuenta y en este iPhone. No se puede deshacer.";
const DELETE_ACCOUNT_APPLE_STEP = "Para terminar, confírmalo con Apple.";
const DELETE_ACCOUNT_ERROR =
  "No se ha podido eliminar la cuenta. Comprueba la conexión e inténtalo de nuevo.";
const DELETE_ACCOUNT_APPLE_MISMATCH =
  "Lo has confirmado con un Apple ID distinto del de tu cuenta. Inténtalo de nuevo con el mismo.";

// How long signing out waits for the last changes to be uploaded before warning about them.
const SYNC_BEFORE_SIGN_OUT_MS = 5_000;

export default function Settings() {
  const colors = useColors();
  const db = useDatabase();
  const session = useSession();
  const [busy, setBusy] = useState(false);

  const provider = session?.user.app_metadata.provider;
  const providerName =
    typeof provider === "string" ? (PROVIDER_NAMES[provider] ?? null) : null;
  const email = session?.user.email ?? null;

  const confirmSignOut = async () => {
    if (busy) return;
    setBusy(true);
    let pending: boolean;
    try {
      await uploadLastChanges();
      pending = await hasPendingChanges(db);
    } finally {
      setBusy(false);
    }
    Alert.alert(
      "Cerrar sesión",
      pending
        ? "Hay cambios que aún no se han copiado en tu cuenta. Si cierras la sesión ahora, se perderán."
        : "Tus datos se borrarán de este iPhone, pero seguirán en tu cuenta.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: () => void runSignOut(),
        },
      ],
    );
  };

  // The changes not uploaded yet are tried first, for a while: they would be lost.
  const uploadLastChanges = async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      syncNow(db),
      new Promise((resolve) => {
        timer = setTimeout(resolve, SYNC_BEFORE_SIGN_OUT_MS);
      }),
    ]);
    clearTimeout(timer);
  };

  // Once the session is closed, the navigation goes to the sign-in screen by itself.
  const runSignOut = async () => {
    setBusy(true);
    try {
      await signOut(db);
    } catch {
      setBusy(false);
      Alert.alert("Cerrar sesión", SIGN_OUT_ERROR);
    }
  };

  const confirmDeleteAccount = () => {
    if (busy || session === null) return;
    const user = session.user;
    Alert.alert(
      "Eliminar cuenta",
      usesApple(user)
        ? `${DELETE_ACCOUNT_WARNING} ${DELETE_ACCOUNT_APPLE_STEP}`
        : DELETE_ACCOUNT_WARNING,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar cuenta",
          style: "destructive",
          onPress: () => void runDeleteAccount(user),
        },
      ],
    );
  };

  // Once the account is deleted, the session is closed and the navigation goes to the sign-in
  // screen by itself.
  const runDeleteAccount = async (user: User) => {
    setBusy(true);
    let outcome: DeleteAccountOutcome;
    try {
      outcome = await deleteAccount(db, user);
    } catch {
      outcome = "failed";
    }
    if (outcome === "deleted") return;
    setBusy(false);
    if (outcome === "cancelled") return;
    Alert.alert(
      "Eliminar cuenta",
      outcome === "apple_mismatch"
        ? DELETE_ACCOUNT_APPLE_MISMATCH
        : DELETE_ACCOUNT_ERROR,
    );
  };

  return (
    <MotionScope>
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
      >
        <PendingDigestSection />
        <Section title="Cuenta">
          <View style={styles.account}>
            <Text style={[styles.accountText, { color: colors.text }]}>
              {providerName === null
                ? "Sesión iniciada"
                : `Sesión iniciada con ${providerName}`}
            </Text>
            {email === null ? null : (
              <Text
                style={[styles.accountDetail, { color: colors.textSecondary }]}
              >
                {email}
              </Text>
            )}
            <SyncStatusLine />
          </View>
          <SheetOption
            icon="rectangle.portrait.and.arrow.right"
            fallbackIcon="⎋"
            label="Cerrar sesión"
            destructive
            onPress={() => void confirmSignOut()}
          />
          <SheetOption
            icon="trash"
            fallbackIcon="×"
            label="Eliminar cuenta"
            destructive
            onPress={confirmDeleteAccount}
          />
        </Section>
        <Animated.Text
          layout={MOVE}
          style={[styles.version, { color: colors.textSecondary }]}
        >
          Versión {APP_VERSION}
        </Animated.Text>
      </ScrollView>
    </MotionScope>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, padding: spacing.md },
  account: { gap: spacing.xs, padding: spacing.md },
  accountText: { fontSize: fontSize.body },
  accountDetail: { fontSize: fontSize.caption },
  version: { fontSize: fontSize.caption, textAlign: "center" },
});
