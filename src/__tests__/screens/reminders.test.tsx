// Tests of the screens: the reminders (RF-22 to RF-24, RF-36) and the horizons (RF-33, RF-40,
// RF-41).
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockState,
  mockSync,
  mockScheduled,
  db,
  renderApp,
  drag,
  layOut,
  pressHeaderButton,
  addBoolean,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { Alert, Dimensions, ScrollView } from "react-native";
import { saveEntry } from "@/data/entries-repository";
import { listHabits } from "@/data/habits-repository";
import { listReminders } from "@/data/reminders-repository";
import { notifyReminderRecorded } from "@/notifications/actions";
import { requestHorizon, type Horizon } from "@/shared/horizon-request";

describe("reminders (RF-22 to RF-24, RF-36)", () => {
  const scheduledIds = () => [...mockScheduled.keys()];

  async function createWithReminder() {
    await renderApp("/habits/new");
    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await fireEvent.press(screen.getByText("Añadir"));
    await pressHeaderButton("Guardar");
  }

  test("saving a habit with a reminder schedules it from its next time on", async () => {
    // The picker gives 08:30, and it is 10:00: today's has passed.
    await createWithReminder();

    await waitFor(() => expect(scheduledIds()).toHaveLength(60));
    const reminders = scheduledIds().filter((id) => id.startsWith("reminder."));
    expect(reminders[0]).toMatch(/^reminder\..*\.2026-11-13$/);
    expect(screen).toHavePathname("/");
  });

  test("a habit pending today is also in the digests of today (RF-37)", async () => {
    await createWithReminder();

    await waitFor(() => expect(scheduledIds()).toHaveLength(60));
    expect(scheduledIds()[0]).toBe("digest.2026-11-12.21:00");
  });

  test("warns when reminders are not allowed, and saves the habit anyway (RF-36)", async () => {
    mockState.notificationsAllowed = false;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

    await createWithReminder();

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        "Recordatorios desactivados",
        expect.any(String),
        expect.arrayContaining([
          expect.objectContaining({ text: "Abrir Ajustes" }),
        ]),
      ),
    );
    expect(await listHabits(db)).toHaveLength(1);
    expect(screen).toHavePathname("/");
  });

  test("does not warn about a habit without reminders", async () => {
    mockState.notificationsAllowed = false;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await renderApp("/habits/new");

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Leer");
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(alert).not.toHaveBeenCalled();
  });

  test("does not warn about the reminders of a limit habit, which keeps none (RF-22)", async () => {
    mockState.notificationsAllowed = false;
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await renderApp("/habits/new");

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Dulces");
    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await fireEvent.press(screen.getByText("Añadir"));
    await fireEvent.press(screen.getByText("Límite"));
    await fireEvent.changeText(screen.getByLabelText("Límite"), "3");
    await fireEvent.changeText(screen.getByLabelText("Unidad"), "dulces");
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(alert).not.toHaveBeenCalled();
    expect(await listReminders(db)).toEqual([]);
  });

  test("shows at once what a button of a reminder records (RF-25)", async () => {
    await addBoolean("walk", "Pasear", "21:00");
    await renderApp();
    expect(await screen.findByTestId("habit-walk")).not.toBeChecked();

    await saveEntry(db, { id: "e1", habitId: "walk", date: TODAY, value: 1 });
    await act(async () => notifyReminderRecorded());

    expect(await screen.findByRole("checkbox", { checked: true })).toBeTruthy();
  });

  test("shows at once what a synchronization brings from another device (RF-05)", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();
    expect(await screen.findByTestId("habit-walk")).not.toBeChecked();

    await saveEntry(db, { id: "e1", habitId: "walk", date: TODAY, value: 1 });
    await act(async () => mockSync.listeners.forEach((listener) => listener()));

    expect(await screen.findByRole("checkbox", { checked: true })).toBeTruthy();
  });

  test("a change is uploaded to the account in a moment (RF-28)", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();

    await fireEvent.press(await screen.findByTestId("habit-walk"));

    await waitFor(() => expect(mockSync.syncSoon).toHaveBeenCalledWith(db));
  });

  test("marking a habit done cancels its reminder of today (RF-24)", async () => {
    await addBoolean("walk", "Pasear", "21:00");
    await renderApp();

    await fireEvent.press(await screen.findByTestId("habit-walk"));
    await waitFor(() => expect(scheduledIds()).toHaveLength(60));

    expect(scheduledIds()).not.toContain("reminder.walk-r.2026-11-12");
    expect(scheduledIds()).toContain("reminder.walk-r.2026-11-13");
  });
});

describe("horizons (RF-33, RF-40, RF-41)", () => {
  const PAGE_WIDTH = Dimensions.get("window").width;

  /** Leaves the carousel at `offset` points from the first page. */
  async function scrollPager(offset: number) {
    await fireEvent.scroll(screen.getByTestId("horizon-pager"), {
      nativeEvent: {
        contentOffset: { x: offset, y: 0 },
        contentSize: { width: PAGE_WIDTH * 2, height: 600 },
        layoutMeasurement: { width: PAGE_WIDTH, height: 600 },
      },
    });
  }

  const showWeek = () => scrollPager(PAGE_WIDTH);

  async function openCalendar() {
    await layOut("calendar");
    await drag("day-date", 300, 800);
  }

  test("starts on the habits and slides to the empty week, with its title", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    expect(screen.getByText("Hoy")).toBeTruthy();
    expect(screen.queryByText("Esta semana")).toBeNull();

    await showWeek();

    expect(screen.getByText("Esta semana")).toBeTruthy();
    expect(screen.getByText("9–15 nov")).toBeTruthy();
    expect(
      screen.getByText("Todavía no tienes objetivos semanales."),
    ).toBeTruthy();
    expect(screen.queryByText("Hoy")).toBeNull();
    expect(screen.queryByText("Todavía no tienes hábitos.")).toBeNull();
  });

  test("changes page past the middle of the way, and stays within the ends", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");

    await scrollPager(PAGE_WIDTH * 0.4);
    expect(screen.getByText("Hoy")).toBeTruthy();
    await scrollPager(PAGE_WIDTH * 0.6);
    expect(screen.getByText("Esta semana")).toBeTruthy();
    await scrollPager(PAGE_WIDTH * 1.2);
    expect(screen.getByText("Esta semana")).toBeTruthy();
    await scrollPager(-30);
    expect(screen.getByText("Hoy")).toBeTruthy();
  });

  test("the calendar marks the whole week, also where a month cuts it", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await showWeek();
    await openCalendar();

    for (const day of [9, 10, 11, 13, 14, 15]) {
      expect(
        screen.getByLabelText(`${day} de noviembre de 2026`),
      ).toBeSelected();
    }
    expect(
      screen.getByLabelText("Hoy, 12 de noviembre de 2026"),
    ).toBeSelected();
    expect(screen.getByLabelText("8 de noviembre de 2026")).not.toBeSelected();
    expect(screen.getByLabelText("16 de noviembre de 2026")).not.toBeSelected();
    expect(screen.getByTestId("week-band-2026-11-09")).toBeTruthy();
  });

  test("shares the day: another week shows its dates, and the habits that day", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await showWeek();
    await openCalendar();

    await fireEvent.press(screen.getByLabelText("4 de noviembre de 2026"));

    expect(await screen.findByText("2–8 nov")).toBeTruthy();
    expect(screen.queryByText("Esta semana")).toBeNull();

    await scrollPager(0);
    expect(await screen.findByText("Miércoles, 4 nov")).toBeTruthy();
  });

  test("touching the title of another week goes back to this one and to today", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await showWeek();
    await openCalendar();
    await fireEvent.press(screen.getByLabelText("4 de noviembre de 2026"));
    await screen.findByText("2–8 nov");

    await fireEvent.press(screen.getByText("2–8 nov"));

    expect(await screen.findByText("Esta semana")).toBeTruthy();
    await scrollPager(0);
    expect(await screen.findByText("Hoy")).toBeTruthy();
  });

  describe("tapping a notification (RF-26, RF-37, RF-49, RF-63)", () => {
    const tap = (horizon: Horizon) => act(async () => requestHorizon(horizon));

    test("a progress digest opens this week, from the habits of another day", async () => {
      await renderApp();
      await screen.findByText("Todavía no tienes hábitos.");
      await openCalendar();
      await fireEvent.press(screen.getByLabelText("4 de noviembre de 2026"));
      await screen.findByText("Miércoles, 4 nov");
      // The ScrollView of the tests is a class whose methods are mocks.
      const { prototype } = ScrollView as unknown as {
        prototype: { scrollTo: () => void };
      };
      const scrollTo = jest.spyOn(prototype, "scrollTo");
      scrollTo.mockClear();

      await tap("weekly");

      expect(await screen.findByText("Esta semana")).toBeTruthy();
      expect(screen.getByText("9–15 nov")).toBeTruthy();
      expect(scrollTo).toHaveBeenCalledWith({
        x: PAGE_WIDTH,
        animated: false,
      });
    });

    test("a reminder goes back to today's habits, from the weekly page", async () => {
      await renderApp();
      await screen.findByText("Todavía no tienes hábitos.");
      await showWeek();

      await tap("habits");

      expect(await screen.findByText("Hoy")).toBeTruthy();
      expect(screen.queryByText("Esta semana")).toBeNull();
    });

    test("a long-term goal digest opens today's long-term goals, from another day", async () => {
      await renderApp();
      await screen.findByText("Todavía no tienes hábitos.");
      await openCalendar();
      await fireEvent.press(screen.getByLabelText("4 de noviembre de 2026"));
      await screen.findByText("Miércoles, 4 nov");

      await tap("longTerm");

      expect(await screen.findByText("Metas")).toBeTruthy();
      expect(screen.queryByText("Miércoles, 4 nov")).toBeNull();
    });

    test("a notification that starts the app opens its page", async () => {
      requestHorizon("weekly");

      await renderApp();

      expect(await screen.findByText("Esta semana")).toBeTruthy();
      expect(screen.queryByText("Hoy")).toBeNull();
    });

    test("a form that is open stays on top, with what was typed", async () => {
      await renderApp("/habits/new");
      const name = await screen.findByLabelText("Nombre");
      await fireEvent.changeText(name, "Meditar");

      await tap("weekly");

      expect(screen).toHavePathname("/habits/new");
      expect(screen.getByLabelText("Nombre").props.value).toBe("Meditar");
    });
  });
});
