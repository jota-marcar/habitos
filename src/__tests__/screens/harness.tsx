// What the tests of the screens share: they run with the real navigation and a real database on
// the SQLite built into Node. Tests cannot live in src/app: Expo Router would treat each file as
// a screen.
//
// This file mocks the native modules, the clock and the services, so every test file of the
// screens imports it before anything else: a module loaded before the mocks keeps the real ones.
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { AppState, StyleSheet, type AppStateStatus } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";

import Today from "@/app/index";
import EditHabit from "@/app/habits/[id]/edit";
import NewHabit from "@/app/habits/new";
import Settings from "@/app/settings";
import Statistics from "@/app/statistics";
import SignIn from "@/app/sign-in";
import EditLongTermGoal from "@/app/long-term-goals/[id]/edit";
import NewLongTermGoal from "@/app/long-term-goals/new";
import EditWeeklyGoal from "@/app/weekly-goals/[id]/edit";
import NewWeeklyGoal from "@/app/weekly-goals/new";
import { addHabit } from "@/data/habits-repository";
import { habit, openMigratedDatabase, version } from "@/data/testing/fixtures";
import type { TestDatabase } from "@/data/testing/node-database";
import { localDate } from "@/domain/dates";
import {
  DEFAULT_PENDING_DIGEST,
  type PendingDigestSettings,
} from "@/domain/digests";
import { localTime } from "@/domain/times";
import { AppStack, STACK_SETTINGS } from "@/ui/app-stack";
import { DatabaseContext } from "@/ui/database";
import { SessionContext } from "@/ui/session";
import { SETTLE_DELAY_MS } from "@/ui/use-tracked-page";

// Thursday, 12 November 2026: after the day the fixtures are created (2026-11-01).
export const TODAY = localDate("2026-11-12");
const PICKED_TIME = new Date(2026, 10, 12, 8, 30);

/**
 * What the mocks below answer and a test can change. It is one object because a test cannot
 * reassign a variable it imports. The `beforeEach` of this file sets it back for every test,
 * except the height of the home indicator, which the tests that change it set back themselves.
 */
export const mockState: {
  today: string;
  session: Session | null;
  picked: Date;
  syncRecord: { lastCopiedAt: number | null; failingSince: number | null };
  pendingDigest: PendingDigestSettings;
  pendingDigestSaveFails: boolean;
  bottomInset: number;
  notificationsAllowed: boolean;
} = {
  today: TODAY,
  session: null,
  picked: PICKED_TIME,
  syncRecord: { lastCopiedAt: null, failingSince: null },
  pendingDigest: DEFAULT_PENDING_DIGEST,
  pendingDigestSaveFails: false,
  bottomInset: 0,
  notificationsAllowed: true,
};

jest.mock("@/shared/clock", () => ({
  ...jest.requireActual("@/shared/clock"),
  today: () => jest.requireActual("@/domain/dates").localDate(mockState.today),
  // 10:00 of the current day, for the reminders.
  now: () => new Date(`${mockState.today}T10:00:00`),
}));

let mockIdCounter = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `id-${++mockIdCounter}`,
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  digestStringAsync: async (_: string, value: string) => `sha256(${value})`,
}));

// The Supabase client: signing in and out only reach these two calls, and deleting the account
// the Edge Function.
export const mockAuth = {
  signInWithIdToken: jest.fn(),
  signOut: jest.fn(),
};
export const mockFunctions = { invoke: jest.fn() };
jest.mock("@/shared/supabase", () => ({
  supabase: () => ({ auth: mockAuth, functions: mockFunctions }),
}));
// The synchronization: the screens only ask for it and listen to what it changes.
export const mockSync = {
  syncNow: jest.fn(async (_db: unknown) => {}),
  syncSoon: jest.fn(),
  listeners: new Set<() => void>(),
};
jest.mock("@/sync/app-sync", () => ({
  syncNow: (db: unknown) => mockSync.syncNow(db),
  syncSoon: (db: unknown) => mockSync.syncSoon(db),
  suspendSync: async () => {},
  resumeSync: () => {},
  onSyncedChanges: (listener: () => void) => {
    mockSync.listeners.add(listener);
    return () => mockSync.listeners.delete(listener);
  },
  onSyncFinished: () => () => {},
}));
// What the device remembers about the synchronizations (RF-53): `mockState.syncRecord`.
export const mockClearSyncRecord = jest.fn(async () => {});
jest.mock("@/sync/sync-record", () => ({
  readSyncRecord: async () => mockState.syncRecord,
  clearSyncRecord: () => mockClearSyncRecord(),
}));
jest.mock("@/shared/config", () => ({
  readAuthConfig: () => ({
    supabaseUrl: "https://project.supabase.co",
    supabaseKey: "sb_publishable_key",
    googleWebClientId: "web.apps.googleusercontent.com",
    googleIosClientId: "ios.apps.googleusercontent.com",
  }),
}));

// The native sign-in buttons are replaced by plain buttons.
export const mockAppleSignIn = jest.fn();
jest.mock("expo-apple-authentication", () => {
  const { createElement } = jest.requireActual("react");
  const { Pressable } = jest.requireActual("react-native");
  return {
    AppleAuthenticationButton: (props: object) =>
      createElement(Pressable, props),
    AppleAuthenticationButtonStyle: { WHITE: 0 },
    AppleAuthenticationButtonType: { SIGN_IN: 0 },
    AppleAuthenticationScope: { EMAIL: 1 },
    signInAsync: (options: unknown) => mockAppleSignIn(options),
  };
});

export const mockGoogle = {
  configure: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
  revokeAccess: jest.fn(),
  hasPreviousSignIn: jest.fn(),
};
jest.mock("@react-native-google-signin/google-signin", () => {
  const { createElement } = jest.requireActual("react");
  const { Pressable } = jest.requireActual("react-native");
  const GoogleSigninButton = (props: object) => createElement(Pressable, props);
  GoogleSigninButton.Size = { Wide: 1 };
  GoogleSigninButton.Color = { Light: "light" };
  return {
    // Read when used: the mock is created after this factory runs.
    get GoogleSignin() {
      return mockGoogle;
    },
    GoogleSigninButton,
    isErrorWithCode: () => false,
    statusCodes: {},
  };
});

export function session(
  provider: string,
  email: string,
  providers: string[] = [provider],
): Session {
  return {
    access_token: "access",
    refresh_token: "refresh",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: "user-1",
      email,
      app_metadata: { provider, providers },
      user_metadata: {},
      aud: "authenticated",
      created_at: "2026-11-17T10:00:00Z",
    },
  };
}

// The native picker is replaced by a button that picks what `mockState.picked` says: 08:30 for the
// reminders, or a day for the deadlines. It shows the day it starts on and the first one it
// allows, to check them.
jest.mock("@react-native-community/datetimepicker", () => {
  const { createElement } = jest.requireActual("react");
  const { Pressable } = jest.requireActual("react-native");
  return function MockDateTimePicker(props: {
    testID: string;
    value: Date;
    minimumDate?: Date;
    onLayout?: (event: unknown) => void;
    onValueChange: (event: unknown, date: Date) => void;
  }) {
    return createElement(Pressable, {
      testID: props.testID,
      accessibilityValue: { text: props.value.toDateString() },
      accessibilityHint: props.minimumDate?.toDateString(),
      onLayout: props.onLayout,
      onPress: () => props.onValueChange({}, mockState.picked),
    });
  };
});

// What the device remembers of the pending digest (RF-37), in memory. Saving it can fail.
jest.mock("@/notifications/pending-digest-store", () => ({
  readPendingDigestSettings: async () => mockState.pendingDigest,
  savePendingDigestSettings: async (settings: PendingDigestSettings) => {
    if (mockState.pendingDigestSaveFails) throw new Error("full");
    mockState.pendingDigest = settings;
  },
}));

// The gesture hint of the reminders (RF-25) is not what these tests look at: it is already
// learned, as it would be after a few days.
jest.mock("@/notifications/gesture-hint-store", () => ({
  readGestureHint: async () => ({ startedOn: null, learned: true }),
  startGestureHint: async () => undefined,
  markGestureLearned: async () => undefined,
}));

// What the device remembers of the order of each list (RF-65), in memory: every test starts with
// the lists in their usual order.
export const mockListOrders = new Map<string, string>();
jest.mock("@/ui/list-order-store", () => ({
  readListOrder: (horizon: string) => mockListOrders.get(horizon) ?? "usual",
  saveListOrder: async (horizon: string, order: string) => {
    mockListOrders.set(horizon, order);
  },
}));

// The height of the home indicator, which the tests have none of unless they set it.
jest.mock("react-native-safe-area-context", () => {
  const actual = jest.requireActual("react-native-safe-area-context");
  return {
    ...actual,
    useSafeAreaInsets: () => ({
      ...actual.useSafeAreaInsets(),
      bottom: mockState.bottomInset,
    }),
  };
});

// The notifications of the device: the permission and what is scheduled, by identifier.
// The haptics played, in order.
export const mockHaptics: string[] = [];
jest.mock("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
  ImpactFeedbackStyle: { Light: "light" },
  notificationAsync: async (type: string) => {
    mockHaptics.push(`notification:${type}`);
  },
  selectionAsync: async () => {
    mockHaptics.push("selection");
  },
  impactAsync: async (style: string) => {
    mockHaptics.push(`impact:${style}`);
  },
}));

export const mockScheduled = new Map<string, unknown>();
jest.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  IosAuthorizationStatus: { PROVISIONAL: 3 },
  getPermissionsAsync: async () => ({
    granted: mockState.notificationsAllowed,
    canAskAgain: false,
  }),
  requestPermissionsAsync: async () => ({
    granted: mockState.notificationsAllowed,
    canAskAgain: false,
  }),
  getAllScheduledNotificationsAsync: async () =>
    [...mockScheduled].map(([identifier, content]) => ({
      identifier,
      content,
    })),
  scheduleNotificationAsync: async (request: {
    identifier: string;
    content: unknown;
  }) => {
    mockScheduled.set(request.identifier, request.content);
  },
  cancelScheduledNotificationAsync: async (identifier: string) => {
    mockScheduled.delete(identifier);
  },
  setNotificationCategoryAsync: async () => undefined,
  cancelAllScheduledNotificationsAsync: async () => {
    mockScheduled.clear();
  },
  dismissAllNotificationsAsync: async () => undefined,
}));

export let db: TestDatabase;

beforeEach(async () => {
  mockState.today = TODAY;
  mockState.picked = PICKED_TIME;
  mockState.pendingDigest = DEFAULT_PENDING_DIGEST;
  mockState.pendingDigestSaveFails = false;
  mockState.notificationsAllowed = true;
  mockScheduled.clear();
  mockListOrders.clear();
  mockState.session = session("apple", "persona@example.com");
  for (const mock of [
    ...Object.values(mockAuth),
    ...Object.values(mockGoogle),
    mockFunctions.invoke,
    mockAppleSignIn,
  ]) {
    mock.mockReset();
  }
  mockAuth.signInWithIdToken.mockResolvedValue({ data: {}, error: null });
  mockAuth.signOut.mockResolvedValue({ error: null });
  mockFunctions.invoke.mockResolvedValue({
    data: { deleted: true },
    error: null,
  });
  mockGoogle.hasPreviousSignIn.mockReturnValue(false);
  mockSync.syncNow.mockReset().mockResolvedValue(undefined);
  mockSync.syncSoon.mockReset();
  mockState.syncRecord = { lastCopiedAt: null, failingSince: null };
  mockClearSyncRecord.mockClear();
  db = await openMigratedDatabase();
});

afterEach(() => {
  db.close();
  jest.restoreAllMocks();
});

export async function renderApp(initialUrl = "/") {
  function Layout() {
    return (
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <SessionContext value={mockState.session}>
          <DatabaseContext value={db}>
            <AppStack />
          </DatabaseContext>
        </SessionContext>
      </GestureHandlerRootView>
    );
  }
  await renderRouter(
    {
      _layout: { default: Layout, unstable_settings: STACK_SETTINGS },
      index: Today,
      "habits/new": NewHabit,
      "habits/[id]/edit": EditHabit,
      "weekly-goals/new": NewWeeklyGoal,
      "weekly-goals/[id]/edit": EditWeeklyGoal,
      "long-term-goals/new": NewLongTermGoal,
      "long-term-goals/[id]/edit": EditLongTermGoal,
      settings: Settings,
      statistics: Statistics,
      "sign-in": SignIn,
    },
    { initialUrl },
  );
}

// Drags a sheet as a finger would: up is a negative translation.
export async function drag(
  testID: string,
  translationY: number,
  velocityY = 0,
) {
  const finger = createGestureController(testID);
  await act(async () => {
    finger.begin();
    finger.activate();
    finger.update({ translationY, velocityY });
    finger.end({ translationY, velocityY });
    // The sheet tells the screen whether it ended open in a microtask, which renderRouter's
    // fake timers hold until they are run.
    jest.runAllTicks();
  });
}

// Jest does not lay views out: a sheet gets the size it would have on a phone. The Reanimated
// mock of expo-router/testing-library creates new shared values on every render, so the size
// must be given again after the sheet renders, right before dragging it.
export async function layOut(testID: string) {
  await fireEvent(
    screen.getByTestId(testID, { includeHiddenElements: true }),
    "layout",
    { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 200 } } },
  );
}

export const layOutMenu = () => layOut("menu");

/** Replaces the state of the app, to make it leave and come back. */
export function spyOnAppState() {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: () => undefined };
    });
  return async (state: AppStateStatus, rightAfter?: () => void) => {
    await act(async () => {
      listeners.forEach((listener) => listener(state));
      rightAfter?.();
    });
  };
}

export async function openMenu() {
  await layOutMenu();
  await drag("menu-strip", -300, -800);
  expect(screen.getByLabelText("Crear")).toBeTruthy();
}

type HeaderBarItem = {
  accessibilityLabel?: string;
  buttonId?: string;
  sfSymbolName?: string;
  variant?: string;
};

/**
 * The buttons of the header of the screen on top. They are native buttons of the bar, not views
 * (`FormHeader`), so they are not in the tree: they are props of the header of the last screen,
 * the one on top.
 */
export function headerButtons() {
  const header = screen.container
    .queryAll((node) => node.props.onPressHeaderBarButtonItem != null)
    .at(-1);
  const left: HeaderBarItem[] = header?.props.headerLeftBarButtonItems ?? [];
  const right: HeaderBarItem[] = header?.props.headerRightBarButtonItems ?? [];
  return { header, left, right };
}

/** Presses a button of the header of the screen on top, as iOS does: by the id of the button. */
export async function pressHeaderButton(label: string) {
  const { header, left, right } = headerButtons();
  const item = [...left, ...right].find(
    (candidate) => candidate.accessibilityLabel === label,
  );
  if (header == null || item?.buttonId == null) {
    throw new Error(`No header button "${label}" on the screen on top`);
  }
  await act(async () => {
    header.props.onPressHeaderBarButtonItem({
      nativeEvent: { buttonId: item.buttonId },
    });
  });
}

/** The names of the habits of the day, from top to bottom. */
export function habitNames() {
  return screen
    .getAllByTestId(/^habit-/)
    .map((row) => row.props.accessibilityLabel as string);
}

/**
 * The names of the habits in the done group, at the bottom of the box (RF-12): the ones after
 * the gap that separates the groups. Both groups are in the same container, so that a habit
 * slides from one to the other.
 */
export function doneNames() {
  const items = screen.getAllByTestId(/^habit-|^day-habits-gap$/);
  const gap = items.findIndex((item) => item.props.testID === "day-habits-gap");
  return items
    .slice(gap + 1)
    .map((row) => row.props.accessibilityLabel as string);
}

/** Lets the pause after the last tap go by, after which the habits move to their group. */
export async function waitForTheMove(ms = SETTLE_DELAY_MS) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

export async function addBoolean(id: string, name: string, time?: string) {
  await addHabit(
    db,
    habit(id, { name }),
    version(id),
    time ? [{ id: `${id}-r`, habitId: id, time: localTime(time) }] : [],
  );
}
