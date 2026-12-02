// The icon at the right of the title that sorts the list of the page (RF-65). It shows the order
// the list is in, not the next one, so that it always says why the list is as it is. Like the
// titles (RF-33), each page has its own, and they fade into each other along the carousel.

import { SymbolView, type SFSymbol } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import type { ListOrder } from "@/domain/list-order";
import { HORIZONS, type Horizon } from "@/shared/horizon-request";

import type { HorizonsState } from "./horizons";
import { spacing, useColors } from "./theme";

const ICON_SIZE = 20;
const HIT_SLOP = {
  top: spacing.md,
  bottom: spacing.md,
  left: spacing.md,
  right: spacing.md,
};

interface OrderIcon {
  readonly icon: SFSymbol;
  /** What is shown where the symbols are not available. */
  readonly fallback: string;
  /** What the order is, said by VoiceOver. */
  readonly label: string;
}

// The usual order is a different one on each page: by the reminders, the order of creation and
// by the deadline.
const USUAL: Record<Horizon, OrderIcon> = {
  habits: {
    icon: "clock",
    fallback: "◷",
    label: "Orden: por recordatorios",
  },
  weekly: {
    icon: "list.bullet",
    fallback: "≡",
    label: "Orden: por creación",
  },
  longTerm: {
    icon: "flag",
    fallback: "⚑",
    label: "Orden: por fecha límite",
  },
};

const BY_COLOR: OrderIcon = {
  icon: "paintpalette",
  fallback: "◐",
  label: "Orden: por color",
};

const BY_NAME: OrderIcon = {
  icon: "textformat.abc",
  fallback: "Aa",
  label: "Orden: alfabético",
};

/** The icon of `order` on the page of `horizon`. */
function orderIcon(horizon: Horizon, order: ListOrder): OrderIcon {
  if (order === "color") return BY_COLOR;
  if (order === "name") return BY_NAME;
  return USUAL[horizon];
}

interface PageOrder {
  readonly order: ListOrder;
  readonly onPress: () => void;
}

function FadingOrderButton({
  horizon,
  index,
  position,
  active,
  order,
  onPress,
}: PageOrder & {
  horizon: Horizon;
  index: number;
  position: SharedValue<number>;
  active: boolean;
}) {
  const colors = useColors();
  // Like the titles: the old one is gone by the middle of the way, where the new one appears.
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - 2 * Math.abs(position.get() - index)),
  }));
  const { icon, fallback, label } = orderIcon(horizon, order);

  return (
    <Animated.View
      pointerEvents={active ? "auto" : "none"}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
      style={[styles.fading, fadeStyle]}
    >
      <Pressable
        testID={`list-order-${horizon}`}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Cambia el orden de la lista"
        // Less on the left, where the title is, so that the two never share a touch.
        hitSlop={{ ...HIT_SLOP, left: spacing.sm }}
        onPress={onPress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <SymbolView
          name={icon}
          size={ICON_SIZE}
          tintColor={colors.textSecondary}
          fallback={
            <Text style={[styles.fallback, { color: colors.textSecondary }]}>
              {fallback}
            </Text>
          }
        />
      </Pressable>
    </Animated.View>
  );
}

export function ListOrderButtons({
  horizons,
  orders,
}: {
  horizons: HorizonsState;
  orders: Readonly<Record<Horizon, PageOrder>>;
}) {
  return (
    <View style={styles.area}>
      {HORIZONS.map((horizon, index) => (
        <FadingOrderButton
          key={horizon}
          horizon={horizon}
          index={index}
          position={horizons.position}
          active={horizon === horizons.horizon}
          {...orders[horizon]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // The icons are all in the same place, one over the other.
  area: { height: ICON_SIZE, width: ICON_SIZE },
  fading: { bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  button: { alignItems: "center", flex: 1, justifyContent: "center" },
  pressed: { opacity: 0.5 },
  fallback: { fontSize: ICON_SIZE * 0.8, lineHeight: ICON_SIZE },
});
