// The "Sign in with Google" button, drawn by the app so that it matches Apple's: the button of
// the library is an older design, with another font, shape and shadow. It follows Google's
// branding guidelines: the light theme, the official "G" (assets/images/google-logo*.png, cut
// unchanged from Google's iOS assets) and its iOS spacing (see docs/arquitectura-sesion.md).

import { Image, Pressable, StyleSheet, Text } from "react-native";

import { GOOGLE_BUTTON_COLORS, spacing } from "./theme";

const LABEL = "Iniciar sesión con Google";

/** Google's iOS button is 44 pt tall with a 20 pt "G": the logo keeps that proportion. */
const LOGO_RATIO = 20 / 44;
/** Apple's proportion between the title and the height of its button, so both titles match. */
const TITLE_RATIO = 0.43;
/** Google's iOS spacing between the "G" and the title, for a 44 pt button. */
const LOGO_GAP_RATIO = 12 / 44;

export function GoogleSignInButton({
  height,
  cornerRadius,
  onPress,
  testID,
}: {
  height: number;
  cornerRadius: number;
  onPress: () => void;
  testID?: string;
}) {
  const logoSize = Math.round(height * LOGO_RATIO);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={LABEL}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          borderRadius: cornerRadius,
          gap: Math.round(height * LOGO_GAP_RATIO),
        },
        pressed && styles.pressed,
      ]}
    >
      <Image
        source={require("../../assets/images/google-logo.png")}
        style={{ width: logoSize, height: logoSize }}
      />
      <Text
        style={[styles.title, { fontSize: Math.round(height * TITLE_RATIO) }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {LABEL}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: GOOGLE_BUTTON_COLORS.fill,
    borderColor: GOOGLE_BUTTON_COLORS.stroke,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
  },
  // Apple's button darkens when pressed; this one fades, like the other buttons of the app.
  pressed: { opacity: 0.6 },
  // Google Sans Medium in Google's guidelines; the system font here, like Apple's title.
  title: { color: GOOGLE_BUTTON_COLORS.text, fontWeight: "500" },
});
