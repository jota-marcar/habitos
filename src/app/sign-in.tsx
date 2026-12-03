// The only screen without a session (RF-01): signing in with Apple or Google. Once Supabase
// has the session, the navigation leaves this screen by itself (see AppStack).
// Apple's and Google's guidelines fix the colors of both buttons, so the violet accent of the
// app is in the mark above them, the one of the launch screen (docs/arquitectura-sesion.md).

import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from "expo-apple-authentication";
import { useState } from "react";
import { ActivityIndicator, Image, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  signInWithApple,
  signInWithGoogle,
  type SignInOutcome,
} from "@/auth/sign-in";
import { GoogleSignInButton } from "@/ui/google-sign-in-button";
import { SIGN_IN_FAILED_MESSAGE } from "@/ui/messages";
import { DIM_DURATION, Fade, MOVE } from "@/ui/motion";
import { fontSize, radius, spacing, useColors } from "@/ui/theme";

// Both buttons share their size and corners, those of the other buttons of the app, and take
// the whole width so that neither is more prominent than the other.
const BUTTON_HEIGHT = 48;
// The size of the mark on the launch screen (app.json), which this screen follows.
const MARK_SIZE = 120;

export default function SignIn() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const signIn = async (provider: () => Promise<SignInOutcome>) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const outcome = await provider();
    // A cancellation is the user's choice: it does not deserve a message.
    setFailed(outcome === "failed");
    setBusy(false);
  };

  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl },
      ]}
    >
      {/* The error and the wait make room for themselves smoothly: everything slides to its
          new place as they fade in or out (ADR-0032). */}
      <View style={styles.welcome}>
        <Animated.View layout={MOVE} style={styles.mark}>
          <Image
            source={require("../../assets/images/splash-icon.png")}
            style={styles.markImage}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
        <Animated.Text
          layout={MOVE}
          style={[styles.title, { color: colors.text }]}
        >
          Hábitos
        </Animated.Text>
        <Animated.Text
          layout={MOVE}
          style={[styles.subtitle, { color: colors.textSecondary }]}
        >
          Inicia sesión para guardar tus hábitos en tu cuenta.
        </Animated.Text>
      </View>

      <Animated.View style={styles.actions} layout={MOVE}>
        {failed ? (
          <Fade>
            <Text
              accessibilityRole="alert"
              style={[styles.error, { color: colors.danger }]}
            >
              {SIGN_IN_FAILED_MESSAGE}
            </Text>
          </Fade>
        ) : null}
        {busy ? (
          <Fade>
            <ActivityIndicator
              testID="signing-in"
              color={colors.primary}
              style={styles.button}
            />
          </Fade>
        ) : null}
        <Animated.View
          layout={MOVE}
          style={[styles.buttons, busy && styles.hidden, DIMMING]}
          pointerEvents={busy ? "none" : "auto"}
        >
          <AppleAuthenticationButton
            testID="sign-in-apple"
            buttonType={AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={radius.md}
            style={styles.button}
            onPress={() => void signIn(signInWithApple)}
          />
          <GoogleSignInButton
            testID="sign-in-google"
            height={BUTTON_HEIGHT}
            cornerRadius={radius.md}
            onPress={() => void signIn(signInWithGoogle)}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// A CSS transition of Reanimated, which the types of StyleSheet do not know.
const DIMMING = {
  transitionDuration: DIM_DURATION,
  transitionProperty: "opacity",
} as const;

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: spacing.lg },
  welcome: { flex: 1, justifyContent: "center", gap: spacing.sm },
  mark: { alignItems: "center", marginBottom: spacing.md },
  markImage: { width: MARK_SIZE, height: MARK_SIZE },
  title: { fontSize: fontSize.large, fontWeight: "700", textAlign: "center" },
  subtitle: { fontSize: fontSize.body, textAlign: "center" },
  actions: { gap: spacing.md },
  buttons: { gap: spacing.md },
  hidden: { opacity: 0.4 },
  button: { height: BUTTON_HEIGHT },
  error: { fontSize: fontSize.caption, textAlign: "center" },
});
