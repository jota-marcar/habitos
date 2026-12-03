// Tests of the screens: signing in and the state of the copy (RF-53).
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockState,
  mockAuth,
  mockClearSyncRecord,
  mockAppleSignIn,
  mockGoogle,
  db,
  renderApp,
  addBoolean,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";

describe("sign-in", () => {
  beforeEach(() => {
    mockState.session = null;
  });

  test("without a session only the sign-in screen is shown (RF-01)", async () => {
    await renderApp();

    expect(
      await screen.findByText(
        "Inicia sesión para guardar tus hábitos en tu cuenta.",
      ),
    ).toBeTruthy();
    expect(screen).toHavePathname("/sign-in");
    expect(screen.queryByText("Todavía no tienes hábitos.")).toBeNull();
  });

  test("a link to a screen of the account leads to the sign-in too", async () => {
    await renderApp("/settings");

    expect(screen).toHavePathname("/sign-in");
  });

  test("signs in with Apple with a nonce: its hash to Apple, the value to Supabase", async () => {
    mockAppleSignIn.mockResolvedValue({ identityToken: "apple-token" });
    await renderApp();

    await fireEvent.press(await screen.findByTestId("sign-in-apple"));

    await waitFor(() => expect(mockAuth.signInWithIdToken).toHaveBeenCalled());
    const sent = mockAuth.signInWithIdToken.mock.lastCall?.[0];
    expect(sent).toEqual({
      provider: "apple",
      token: "apple-token",
      nonce: expect.any(String),
    });
    expect(mockAppleSignIn).toHaveBeenCalledWith(
      expect.objectContaining({ nonce: `sha256(${sent.nonce})` }),
    );
    expect(screen.queryByText(/No se ha podido iniciar sesión/)).toBeNull();
  });

  test("signs in with Google, without nonce (ADR-0017)", async () => {
    mockGoogle.signIn.mockResolvedValue({
      type: "success",
      data: { idToken: "google-token" },
    });
    await renderApp();

    // The app draws Google's button, with the title its guidelines allow, in Spanish.
    await fireEvent.press(
      await screen.findByRole("button", { name: "Iniciar sesión con Google" }),
    );

    await waitFor(() =>
      expect(mockAuth.signInWithIdToken).toHaveBeenCalledWith({
        provider: "google",
        token: "google-token",
        nonce: undefined,
      }),
    );
    expect(mockGoogle.configure).toHaveBeenCalledWith({
      webClientId: "web.apps.googleusercontent.com",
      iosClientId: "ios.apps.googleusercontent.com",
    });
  });

  test("a cancelled sign-in says nothing; a failed one asks to check the connection", async () => {
    mockAppleSignIn.mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
    mockGoogle.signIn.mockResolvedValue({ type: "cancelled", data: null });
    await renderApp();

    await fireEvent.press(await screen.findByTestId("sign-in-apple"));
    await waitFor(() => expect(screen.queryByTestId("signing-in")).toBeNull());
    await fireEvent.press(screen.getByTestId("sign-in-google"));
    await waitFor(() => expect(screen.queryByTestId("signing-in")).toBeNull());
    expect(screen.queryByText(/No se ha podido iniciar sesión/)).toBeNull();
    expect(mockAuth.signInWithIdToken).not.toHaveBeenCalled();

    mockAppleSignIn.mockResolvedValue({ identityToken: "apple-token" });
    mockAuth.signInWithIdToken.mockResolvedValue({
      data: {},
      error: { message: "Network request failed" },
    });
    await fireEvent.press(screen.getByTestId("sign-in-apple"));

    expect(
      await screen.findByText(
        "No se ha podido iniciar sesión. Comprueba que tienes conexión e inténtalo de nuevo.",
      ),
    ).toBeTruthy();
  });

  test("an error of Apple or Google is a failed sign-in too", async () => {
    mockGoogle.signIn.mockRejectedValue(new Error("No connection."));
    await renderApp();

    await fireEvent.press(await screen.findByTestId("sign-in-google"));

    expect(
      await screen.findByText(/No se ha podido iniciar sesión/),
    ).toBeTruthy();
  });
});

describe("state of the copy (RF-53)", () => {
  // The clock of these tests is at 10:00 of the current day.
  const at = (time: string) => new Date(`${TODAY}T${time}:00`).getTime();
  const daysAgo = (days: number) => at("10:00") - days * 24 * 60 * 60 * 1000;

  test("the settings say when it was last copied", async () => {
    mockState.syncRecord = { lastCopiedAt: at("09:55"), failingSince: null };

    await renderApp("/settings");

    expect(await screen.findByTestId("sync-status")).toHaveTextContent(
      "Copiado en tu cuenta hace 5 min",
    );
  });

  test("the settings say nothing before the first copy", async () => {
    await renderApp("/settings");
    await screen.findByLabelText("Cerrar sesión");

    expect(screen.queryByTestId("sync-status")).toBeNull();
  });

  test("the settings say when there are changes to copy", async () => {
    await addBoolean("walk", "Pasear");

    await renderApp("/settings");

    expect(await screen.findByTestId("sync-status")).toHaveTextContent(
      "Hay cambios pendientes de copiar en tu cuenta",
    );
  });

  test("the main screen warns of changes stuck for days", async () => {
    await addBoolean("walk", "Pasear");
    mockState.syncRecord = { lastCopiedAt: null, failingSince: daysAgo(3) };

    await renderApp();

    expect(await screen.findByTestId("sync-warning")).toHaveTextContent(
      "Sin copiar en tu cuenta desde hace 3 días. Comprueba la conexión.",
    );
  });

  test("the main screen says nothing while they are only pending", async () => {
    await addBoolean("walk", "Pasear");
    mockState.syncRecord = { lastCopiedAt: null, failingSince: daysAgo(2) };

    await renderApp();
    await screen.findByText("Pasear");

    expect(screen.queryByTestId("sync-warning")).toBeNull();
  });

  test("signing out forgets it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await renderApp("/settings");
    await fireEvent.press(await screen.findByLabelText("Cerrar sesión"));
    await waitFor(() => expect(alert).toHaveBeenCalled());

    const buttons = alert.mock.lastCall?.[2] as AlertButton[];
    await act(async () => {
      buttons.find((b) => b.text === "Cerrar sesión")?.onPress?.();
    });

    await waitFor(() => expect(mockClearSyncRecord).toHaveBeenCalled());
  });

  test("a tap that cannot be saved says so", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await addBoolean("walk", "Pasear");
    await renderApp();
    await screen.findByText("Pasear");
    jest.spyOn(db, "run").mockRejectedValueOnce(new Error("disk full"));

    await fireEvent.press(screen.getByTestId("habit-walk"));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "No se ha podido guardar",
        "Tu último cambio no se ha guardado. Inténtalo de nuevo.",
      ),
    );
    expect(warn).toHaveBeenCalledWith(
      "A change could not be saved.",
      new Error("disk full"),
    );
  });
});
