// Tests of the screens: the settings, with the pending digest (RF-37) and deleting the account
// (RF-04).
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockState,
  mockAuth,
  mockFunctions,
  mockSync,
  mockAppleSignIn,
  mockGoogle,
  session,
  mockScheduled,
  db,
  renderApp,
  openMenu,
  addBoolean,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";
import { FunctionsHttpError } from "@supabase/supabase-js";
import appJson from "../../../app.json";
import { listHabits } from "@/data/habits-repository";
import { listReminders } from "@/data/reminders-repository";
import { markSynced } from "@/data/testing/fixtures";
import { refreshReminders } from "@/notifications/reminders";
import { DEFAULT_PENDING_DIGEST } from "@/domain/digests";
import { localTime } from "@/domain/times";

describe("settings", () => {
  /** Presses a button of the last native alert, as iOS would. */
  async function pressAlertButton(alert: jest.SpyInstance, label: string) {
    const buttons = alert.mock.lastCall?.[2] as AlertButton[];
    await act(async () => {
      await buttons.find((b) => b.text === label)?.onPress?.();
    });
  }

  async function markEverythingSynced() {
    for (const table of ["habits", "habit_versions", "entries", "reminders"]) {
      await markSynced(db, table);
    }
  }

  test("the menu opens them, with the account of the session (RF-32)", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await openMenu();

    await fireEvent.press(screen.getByLabelText("Ajustes"));

    expect(screen).toHavePathname("/settings");
    expect(await screen.findByText("Sesión iniciada con Apple")).toBeTruthy();
    expect(screen.getByText("persona@example.com")).toBeTruthy();
  });

  describe("pending digest (RF-37)", () => {
    const digests = () =>
      [...mockScheduled.keys()].filter((id) => id.startsWith("digest."));

    test("is on by default, at 21:00", async () => {
      await addBoolean("walk", "Pasear");
      await renderApp("/settings");

      const toggle = await screen.findByLabelText("Aviso de pendientes");

      expect(toggle.props.value).toBe(true);
      expect(screen.getByTestId("pending-digest-time")).toBeTruthy();
      expect(screen.queryByText(/No recibirás el aviso/)).toBeNull();
    });

    test("turning it off stops the digest and says what is no longer received", async () => {
      await addBoolean("walk", "Pasear");
      await refreshReminders(db);
      expect(digests()).toContain(`digest.${TODAY}.21:00`);
      await renderApp("/settings");

      await fireEvent(
        await screen.findByLabelText("Aviso de pendientes"),
        "valueChange",
        false,
      );

      expect(
        await screen.findByText(
          "No recibirás el aviso de lo que te queda por hacer o apuntar.",
        ),
      ).toBeTruthy();
      expect(screen.queryByTestId("pending-digest-time")).toBeNull();
      expect(mockState.pendingDigest).toEqual({
        enabled: false,
        time: "21:00",
      });
      await waitFor(() => expect(digests()).toEqual([]));
    });

    test("a new time applies at once, also to today's digest", async () => {
      await addBoolean("walk", "Pasear");
      mockState.picked = new Date(2026, 10, 12, 18, 45);
      await renderApp("/settings");

      await fireEvent.press(await screen.findByTestId("pending-digest-time"));

      expect(mockState.pendingDigest).toEqual({ enabled: true, time: "18:45" });
      await waitFor(() => expect(digests()).toContain(`digest.${TODAY}.18:45`));
      expect(digests()).not.toContain(`digest.${TODAY}.21:00`);
    });

    test("turning it on again brings back the last time chosen", async () => {
      mockState.pendingDigest = { enabled: false, time: localTime("19:30") };
      await addBoolean("walk", "Pasear");
      await renderApp("/settings");

      await fireEvent(
        await screen.findByLabelText("Aviso de pendientes"),
        "valueChange",
        true,
      );

      expect(mockState.pendingDigest).toEqual({ enabled: true, time: "19:30" });
      await waitFor(() => expect(digests()).toContain(`digest.${TODAY}.19:30`));
    });

    test("if it cannot be saved, it says so and keeps what there was", async () => {
      const alert = jest.spyOn(Alert, "alert");
      jest.spyOn(console, "warn").mockImplementation(() => undefined);
      mockState.pendingDigestSaveFails = true;
      await renderApp("/settings");

      const toggle = await screen.findByLabelText("Aviso de pendientes");
      await fireEvent(toggle, "valueChange", false);

      expect(alert).toHaveBeenCalledWith(
        "Aviso de pendientes",
        "No se ha podido guardar el cambio. Inténtalo de nuevo.",
      );
      expect(
        (await screen.findByLabelText("Aviso de pendientes")).props.value,
      ).toBe(true);
      expect(mockState.pendingDigest).toEqual(DEFAULT_PENDING_DIGEST);
    });
  });

  test("shows the version of the app, the one in app.json (RF-54)", async () => {
    await renderApp("/settings");

    expect(
      await screen.findByText(`Versión ${appJson.expo.version}`),
    ).toBeTruthy();
  });

  test("signing out removes the data and the notifications of the device (RF-03)", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await addBoolean("walk", "Pasear", "08:30");
    await markEverythingSynced();
    mockScheduled.set("reminder", {});
    await renderApp("/settings");

    await fireEvent.press(await screen.findByLabelText("Cerrar sesión"));
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Cerrar sesión",
        "Tus datos se borrarán de este iPhone, pero seguirán en tu cuenta.",
        expect.any(Array),
      ),
    );

    await pressAlertButton(alert, "Cancelar");
    expect(await listHabits(db)).toHaveLength(1);
    expect(mockAuth.signOut).not.toHaveBeenCalled();

    await pressAlertButton(alert, "Cerrar sesión");

    await waitFor(() =>
      expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "local" }),
    );
    expect(await listHabits(db)).toEqual([]);
    expect(await listReminders(db)).toEqual([]);
    expect(mockScheduled.size).toBe(0);
    // Google was not used: there is nothing to forget.
    expect(mockGoogle.signOut).not.toHaveBeenCalled();
  });

  test("signing out uploads the last changes first, and then there is nothing to lose (RF-03)", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await addBoolean("walk", "Pasear");
    mockSync.syncNow.mockImplementation(markEverythingSynced);
    await renderApp("/settings");

    await fireEvent.press(await screen.findByLabelText("Cerrar sesión"));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Cerrar sesión",
        "Tus datos se borrarán de este iPhone, pero seguirán en tu cuenta.",
        expect.any(Array),
      ),
    );
    expect(mockSync.syncNow).toHaveBeenCalledWith(db);
  });

  test("warns that the changes not uploaded yet will be lost (RF-03)", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await addBoolean("walk", "Pasear");
    await renderApp("/settings");

    await fireEvent.press(await screen.findByLabelText("Cerrar sesión"));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Cerrar sesión",
        expect.stringContaining("Si cierras la sesión ahora, se perderán."),
        expect.any(Array),
      ),
    );
  });

  test("with Google, signing out also forgets the Google account on the device", async () => {
    const alert = jest.spyOn(Alert, "alert");
    mockState.session = session("google", "persona@gmail.com");
    mockGoogle.hasPreviousSignIn.mockReturnValue(true);
    await renderApp("/settings");
    expect(await screen.findByText("Sesión iniciada con Google")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Cerrar sesión"));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await pressAlertButton(alert, "Cerrar sesión");

    await waitFor(() => expect(mockAuth.signOut).toHaveBeenCalled());
    expect(mockGoogle.signOut).toHaveBeenCalled();
  });

  test("if signing out fails, it says so and the session stays open", async () => {
    const alert = jest.spyOn(Alert, "alert");
    mockAuth.signOut.mockRejectedValue(new Error("Keychain failure."));
    await renderApp("/settings");

    await fireEvent.press(await screen.findByLabelText("Cerrar sesión"));
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await pressAlertButton(alert, "Cerrar sesión");

    await waitFor(() =>
      expect(alert).toHaveBeenLastCalledWith(
        "Cerrar sesión",
        "No se ha podido cerrar la sesión. Inténtalo de nuevo.",
      ),
    );
    expect(screen).toHavePathname("/settings");
  });

  describe("deleting the account (RF-04)", () => {
    const WARNING =
      "Se borrarán para siempre todos tus hábitos y su historial, en tu cuenta y en este iPhone. No se puede deshacer.";
    const ERROR =
      "No se ha podido eliminar la cuenta. Comprueba la conexión e inténtalo de nuevo.";

    async function confirmDeletion(alert: jest.SpyInstance) {
      await fireEvent.press(await screen.findByLabelText("Eliminar cuenta"));
      await pressAlertButton(alert, "Eliminar cuenta");
    }

    test("with Google, deletes the account and then everything on the device", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockState.session = session("google", "persona@gmail.com");
      mockGoogle.hasPreviousSignIn.mockReturnValue(true);
      await addBoolean("walk", "Pasear", "08:30");
      mockScheduled.set("reminder", {});
      await renderApp("/settings");

      await fireEvent.press(await screen.findByLabelText("Eliminar cuenta"));
      expect(alert).toHaveBeenCalledWith(
        "Eliminar cuenta",
        WARNING,
        expect.any(Array),
      );
      await pressAlertButton(alert, "Cancelar");
      expect(mockFunctions.invoke).not.toHaveBeenCalled();

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "local" }),
      );
      expect(mockFunctions.invoke).toHaveBeenCalledWith("delete-account", {
        body: { appleAuthorizationCode: undefined },
      });
      expect(mockAppleSignIn).not.toHaveBeenCalled();
      expect(await listHabits(db)).toEqual([]);
      expect(await listReminders(db)).toEqual([]);
      expect(mockScheduled.size).toBe(0);
      expect(mockGoogle.revokeAccess).toHaveBeenCalled();
    });

    test("with Apple, asks Apple for a new authorization, which the function revokes", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockAppleSignIn.mockResolvedValue({ authorizationCode: "code" });
      await renderApp("/settings");

      await fireEvent.press(await screen.findByLabelText("Eliminar cuenta"));
      expect(alert).toHaveBeenCalledWith(
        "Eliminar cuenta",
        `${WARNING} Para terminar, confírmalo con Apple.`,
        expect.any(Array),
      );
      await pressAlertButton(alert, "Eliminar cuenta");

      await waitFor(() => expect(mockAuth.signOut).toHaveBeenCalled());
      expect(mockAppleSignIn).toHaveBeenCalledWith({ requestedScopes: [] });
      expect(mockFunctions.invoke).toHaveBeenCalledWith("delete-account", {
        body: { appleAuthorizationCode: "code" },
      });
      // Google was not used: there is nothing to disconnect.
      expect(mockGoogle.revokeAccess).not.toHaveBeenCalled();
    });

    test("an account of Google linked to Apple asks Apple too", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockState.session = session("google", "persona@gmail.com", [
        "google",
        "apple",
      ]);
      mockAppleSignIn.mockResolvedValue({ authorizationCode: "code" });
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(mockFunctions.invoke).toHaveBeenCalledWith("delete-account", {
          body: { appleAuthorizationCode: "code" },
        }),
      );
    });

    test("if the sign-in with Apple is cancelled, nothing changes", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockAppleSignIn.mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
      await addBoolean("walk", "Pasear");
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() => expect(mockAppleSignIn).toHaveBeenCalled());
      expect(mockFunctions.invoke).not.toHaveBeenCalled();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(await listHabits(db)).toHaveLength(1);
    });

    test.each([
      ["Apple fails", { appleFails: true, error: null }],
      [
        "the function cannot be reached",
        { appleFails: false, error: new Error("Offline.") },
      ],
      [
        "the function answers with an error",
        {
          appleFails: false,
          error: new FunctionsHttpError({
            json: async () => ({ error: "apple_unavailable" }),
          }),
        },
      ],
      [
        "the answer of the function cannot be read",
        {
          appleFails: false,
          error: new FunctionsHttpError({
            json: async () => {
              throw new Error("Not JSON.");
            },
          }),
        },
      ],
    ])(
      "if %s, it says so and nothing changes",
      async (_case, { appleFails, error }) => {
        const alert = jest.spyOn(Alert, "alert");
        if (appleFails)
          mockAppleSignIn.mockRejectedValue(new Error("Failure."));
        else mockAppleSignIn.mockResolvedValue({ authorizationCode: "code" });
        mockFunctions.invoke.mockResolvedValue({ data: null, error });
        await addBoolean("walk", "Pasear");
        await renderApp("/settings");

        await confirmDeletion(alert);

        await waitFor(() =>
          expect(alert).toHaveBeenLastCalledWith("Eliminar cuenta", ERROR),
        );
        expect(await listHabits(db)).toHaveLength(1);
        expect(mockAuth.signOut).not.toHaveBeenCalled();
        expect(screen).toHavePathname("/settings");
      },
    );

    test("if Apple gives no authorization code, it says so", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockAppleSignIn.mockResolvedValue({ authorizationCode: null });
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(alert).toHaveBeenLastCalledWith("Eliminar cuenta", ERROR),
      );
      expect(mockFunctions.invoke).not.toHaveBeenCalled();
    });

    test("with another Apple ID than the account's, it says so", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockAppleSignIn.mockResolvedValue({ authorizationCode: "code" });
      mockFunctions.invoke.mockResolvedValue({
        data: null,
        error: new FunctionsHttpError({
          json: async () => ({ error: "apple_account_mismatch" }),
        }),
      });
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(alert).toHaveBeenLastCalledWith(
          "Eliminar cuenta",
          "Lo has confirmado con un Apple ID distinto del de tu cuenta. Inténtalo de nuevo con el mismo.",
        ),
      );
      expect(mockAuth.signOut).not.toHaveBeenCalled();
    });

    test("once the account is deleted, the device forgets it even if a step fails", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockState.session = session("google", "persona@gmail.com");
      mockGoogle.hasPreviousSignIn.mockReturnValue(true);
      mockGoogle.revokeAccess.mockRejectedValue(new Error("Offline."));
      await addBoolean("walk", "Pasear");
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(mockAuth.signOut).toHaveBeenCalledWith({ scope: "local" }),
      );
      expect(await listHabits(db)).toEqual([]);
    });

    test("if signing out fails at the end, it says so", async () => {
      const alert = jest.spyOn(Alert, "alert");
      mockState.session = session("google", "persona@gmail.com");
      mockAuth.signOut.mockRejectedValue(new Error("Keychain failure."));
      await renderApp("/settings");

      await confirmDeletion(alert);

      await waitFor(() =>
        expect(alert).toHaveBeenLastCalledWith("Eliminar cuenta", ERROR),
      );
    });
  });
});
