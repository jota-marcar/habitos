// The navigation of the app (ADR-0010): a Stack that opens on the day, the only main screen,
// with the forms as modals over it. Without a session, only the sign-in screen exists (RF-01).
// Its own file so the tests can use it.

import { Stack, useSegments } from "expo-router";
import { useEffect } from "react";

import { recordScreen } from "@/shared/error-reporting";

import { useSession } from "./session";
import { useColors } from "./theme";

/**
 * The day is always under the other screens, so that the modal is presented as such even when
 * the app opens on it from a link. The layout exports it as `unstable_settings`.
 */
export const STACK_SETTINGS = { anchor: "index" };

export function AppStack() {
  const colors = useColors();
  const signedIn = useSession() !== null;
  useScreenTrail();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.background },
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerShadowVisible: false,
      }}
    >
      <Stack.Protected guard={signedIn} redirectTo="/sign-in">
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen
          name="habits/new"
          options={{ title: "Nuevo hábito", presentation: "modal" }}
        />
        <Stack.Screen
          name="habits/[id]/edit"
          options={{ title: "Editar hábito", presentation: "modal" }}
        />
        <Stack.Screen
          name="weekly-goals/new"
          options={{ title: "Nuevo objetivo", presentation: "modal" }}
        />
        <Stack.Screen
          name="weekly-goals/[id]/edit"
          options={{ title: "Editar objetivo", presentation: "modal" }}
        />
        <Stack.Screen
          name="long-term-goals/new"
          options={{ title: "Nueva meta", presentation: "modal" }}
        />
        <Stack.Screen
          name="long-term-goals/[id]/edit"
          options={{ title: "Editar meta", presentation: "modal" }}
        />
        <Stack.Screen
          name="statistics"
          options={{ title: "Estadísticas", presentation: "modal" }}
        />
        <Stack.Screen
          name="settings"
          options={{ title: "Ajustes", presentation: "modal" }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

/**
 * Leaves the trail of the screens for the error reports (ADR-0026). The segments are the
 * pattern of the route (`habits/[id]/edit`), never its values.
 */
function useScreenTrail() {
  const route = `/${useSegments().join("/")}`;
  useEffect(() => recordScreen(route), [route]);
}
