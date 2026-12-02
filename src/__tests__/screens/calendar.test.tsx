// Tests of the screens: the calendar (RF-18, RF-31).
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockState,
  db,
  renderApp,
  drag,
  layOut,
  spyOnAppState,
  openMenu,
  pressHeaderButton,
  addBoolean,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { createGestureController } from "react-native-gesture-handler/jest-utils";
import { listEntries } from "@/data/entries-repository";
import {
  addHabit,
  listHabitVersions,
  listHabits,
} from "@/data/habits-repository";
import { habit, version } from "@/data/testing/fixtures";
import { localDate, type Weekday } from "@/domain/dates";
import { scheduledDaysFrom } from "@/domain/testing/schedule";

describe("calendar (RF-18, RF-31)", () => {
  async function addWater() {
    await addHabit(
      db,
      habit("water", { name: "Beber agua", type: "quantitative" }),
      version("water", { target: 2, unit: "L", increment: 0.25 }),
    );
  }

  async function addOnWeekday(id: string, name: string, weekday: Weekday) {
    await addHabit(
      db,
      habit(id, { name }),
      version(id, { scheduledDays: scheduledDaysFrom([weekday]) }),
    );
  }

  /** Pulls the calendar down from the date. Down is a positive translation. */
  async function openCalendar() {
    await layOut("calendar");
    await drag("day-date", 300, 800);
    expect(screen.getByLabelText("Cerrar el calendario")).toBeTruthy();
  }

  async function chooseDay(label: string) {
    await openCalendar();
    await fireEvent.press(screen.getByLabelText(label));
  }

  /** Drags the months of the calendar sideways: to the left is a negative translation. */
  async function swipeMonths(translationX: number, velocityX = 0) {
    const finger = createGestureController("calendar-months");
    await act(async () => {
      finger.begin();
      finger.activate();
      finger.update({ translationX, velocityX });
      finger.end({ translationX, velocityX });
      jest.runAllTicks();
    });
  }

  test("is hidden until it is pulled down from the date, and opens in the month of today", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    expect(screen.queryByText("Noviembre 2026")).toBeNull();

    await layOut("calendar");
    await drag("day-date", 20);
    expect(screen.queryByText("Noviembre 2026")).toBeNull();

    await openCalendar();

    expect(screen.getByText("Noviembre 2026")).toBeTruthy();
    expect(screen.getByText("X")).toBeTruthy();
    // The current day is told apart and, as it is the one on screen, selected.
    expect(
      screen.getByLabelText("Hoy, 12 de noviembre de 2026"),
    ).toBeSelected();
    expect(screen.getByLabelText("11 de noviembre de 2026")).not.toBeSelected();
    expect(screen.queryByLabelText("31 de noviembre de 2026")).toBeNull();
  });

  test("choosing a past day closes it and shows that day, which can be recorded (RF-19)", async () => {
    await addOnWeekday("tuesday", "Solo martes", 1);
    await addOnWeekday("thursday", "Solo jueves", 3);
    await renderApp();
    await screen.findByText("Solo jueves");

    await chooseDay("10 de noviembre de 2026");

    expect(screen.queryByText("Noviembre 2026")).toBeNull();
    expect(screen.getByText("Martes, 10 nov")).toBeTruthy();
    expect(await screen.findByText("Solo martes")).toBeTruthy();
    expect(screen.queryByText("Solo jueves")).toBeNull();

    await fireEvent.press(screen.getByTestId("habit-tuesday"));

    expect(await screen.findByRole("checkbox", { checked: true })).toBeTruthy();
    expect(
      await listEntries(db, localDate("2026-11-01"), localDate("2026-11-30")),
    ).toEqual([
      expect.objectContaining({
        habitId: "tuesday",
        date: "2026-11-10",
        value: 1,
      }),
    ]);

    // The calendar now tells both days apart.
    await openCalendar();
    expect(screen.getByLabelText("10 de noviembre de 2026")).toBeSelected();
    expect(
      screen.getByLabelText("Hoy, 12 de noviembre de 2026"),
    ).not.toBeSelected();
  });

  test("a future day can be seen but not recorded (RF-20)", async () => {
    await addWater();
    await renderApp();
    await screen.findByText("Beber agua");

    await chooseDay("13 de noviembre de 2026");

    expect(screen.getByText("Viernes, 13 nov")).toBeTruthy();

    await fireEvent.press(await screen.findByTestId("habit-water"));
    await fireEvent(screen.getByTestId("habit-water"), "longPress");

    // In the row and in the title of the options: nothing was added.
    expect(await screen.findAllByText("0 / 2 L")).toHaveLength(2);
    expect(screen.queryByLabelText("Restar 0,25 L")).toBeNull();
    expect(screen.queryByLabelText("Escribir la cantidad")).toBeNull();
    expect(screen.getByLabelText("Editar")).toBeTruthy();
    expect(screen.getByLabelText("Archivar")).toBeTruthy();
    expect(screen.getByLabelText("Eliminar")).toBeTruthy();
    expect(
      await listEntries(db, localDate("2026-11-01"), localDate("2026-11-30")),
    ).toEqual([]);
  });

  test("says when no habit is due on another day", async () => {
    await addOnWeekday("thursday", "Solo jueves", 3);
    await renderApp();
    await screen.findByText("Solo jueves");

    await chooseDay("13 de noviembre de 2026");

    expect(
      await screen.findByText("Este día no toca ningún hábito."),
    ).toBeTruthy();
  });

  test("touching the date of another day goes back to today (RF-21)", async () => {
    await addOnWeekday("thursday", "Solo jueves", 3);
    await renderApp();
    await chooseDay("10 de noviembre de 2026");
    await waitFor(() => expect(screen.queryByText("Solo jueves")).toBeNull());

    await fireEvent.press(screen.getByText("Martes, 10 nov"));

    expect(screen.getByText("Hoy")).toBeTruthy();
    expect(await screen.findByText("Solo jueves")).toBeTruthy();
  });

  test("dragging it sideways changes the month (RF-18)", async () => {
    await renderApp();
    await openCalendar();

    await swipeMonths(-200);
    expect(screen.getByText("Diciembre 2026")).toBeTruthy();

    await swipeMonths(-5, -800);
    expect(screen.getByText("Enero 2027")).toBeTruthy();

    // A drag that does not go on stays in the month.
    await layOut("calendar-months-box");
    await swipeMonths(30);
    expect(screen.getByText("Enero 2027")).toBeTruthy();

    await swipeMonths(200);
    await swipeMonths(200);
    await swipeMonths(200);
    expect(screen.getByText("Octubre 2026")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("25 de octubre de 2026"));

    expect(screen.getByText("Domingo, 25 oct")).toBeTruthy();

    // It opens again in the month of the day on screen.
    await openCalendar();
    expect(screen.getByText("Octubre 2026")).toBeTruthy();
  });

  test("closed without choosing a day, it goes back to the month of the day on screen", async () => {
    await renderApp();
    await openCalendar();
    await swipeMonths(-200);
    expect(screen.getByText("Diciembre 2026")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Cerrar el calendario"));

    expect(screen.queryByLabelText("Cerrar el calendario")).toBeNull();
    expect(screen.getByText("Hoy")).toBeTruthy();

    await openCalendar();
    expect(screen.getByText("Noviembre 2026")).toBeTruthy();
  });

  test("closes when dragged up", async () => {
    await renderApp();
    await openCalendar();

    await layOut("calendar");
    await drag("calendar-drag", -10, -50);
    expect(screen.getByText("Noviembre 2026")).toBeTruthy();

    await layOut("calendar");
    await drag("calendar-drag", -200, -800);
    expect(screen.queryByText("Noviembre 2026")).toBeNull();
  });

  test("is pulled down from the list only when it is scrolled to the top (RF-31)", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();
    await screen.findByText("Pasear");
    const scrollTo = (y: number) =>
      fireEvent.scroll(screen.getByTestId("day-habits"), {
        nativeEvent: {
          contentOffset: { x: 0, y },
          contentSize: { width: 390, height: 2000 },
          layoutMeasurement: { width: 390, height: 600 },
        },
      });

    await layOut("calendar");
    await scrollTo(120);
    await drag("day-list", 300, 800);
    expect(screen.queryByText("Noviembre 2026")).toBeNull();

    await layOut("calendar");
    await scrollTo(0);
    await drag("day-list", 300, 800);
    expect(screen.getByText("Noviembre 2026")).toBeTruthy();
  });

  test("is pulled down from an empty day too", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");

    await layOut("calendar");
    await drag("day-list", 300, 800);

    expect(screen.getByText("Noviembre 2026")).toBeTruthy();
  });

  test("the form says the changes apply from today when it is opened from another day, and going back keeps the day (RF-09)", async () => {
    await addWater();
    await renderApp();
    await chooseDay("10 de noviembre de 2026");

    await fireEvent(await screen.findByTestId("habit-water"), "longPress");
    await fireEvent.press(screen.getByLabelText("Editar"));

    expect(screen).toHavePathname("/habits/water/edit");
    expect(
      await screen.findByText("Los cambios se aplican desde hoy"),
    ).toBeTruthy();

    await pressHeaderButton("Cancelar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(screen.getByText("Martes, 10 nov")).toBeTruthy();
  });

  test("the form opened from today does not say when the changes apply", async () => {
    await addWater();
    await renderApp();

    await fireEvent(await screen.findByTestId("habit-water"), "longPress");
    await fireEvent.press(screen.getByLabelText("Editar"));

    expect(await screen.findByDisplayValue("Beber agua")).toBeTruthy();
    expect(screen.queryByText("Los cambios se aplican desde hoy")).toBeNull();
  });

  async function createFromMenu(name: string) {
    await openMenu();
    await fireEvent.press(screen.getByLabelText("Crear"));
    await fireEvent.changeText(screen.getByLabelText("Nombre"), name);
  }

  test("a habit created from a future day starts that day, and the form says so (RF-06)", async () => {
    await renderApp();
    await chooseDay("14 de noviembre de 2026");

    await createFromMenu("Correr");
    expect(screen.getByText("Empieza el 14 de noviembre de 2026")).toBeTruthy();
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(screen.getByText("Sábado, 14 nov")).toBeTruthy();
    expect(await screen.findByText("Correr")).toBeTruthy();
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ name: "Correr", createdOn: "2026-11-14" }),
    ]);
    expect(await listHabitVersions(db)).toEqual([
      expect.objectContaining({ effectiveFrom: "2026-11-14" }),
    ]);

    // It is not due before that day.
    await chooseDay("13 de noviembre de 2026");
    expect(await screen.findByText("Viernes, 13 nov")).toBeTruthy();
    expect(screen.queryByText("Correr")).toBeNull();
  });

  test("a one-off habit created from a future day is due that day only, and the form says so (RF-06)", async () => {
    await renderApp();
    await chooseDay("14 de noviembre de 2026");

    await createFromMenu("Hacer la compra");
    await fireEvent(
      screen.getByLabelText("Repetir cada semana"),
      "valueChange",
      false,
    );
    expect(screen.getByText("Solo el sábado, 14 nov")).toBeTruthy();
    expect(screen.queryByText(/^Empieza el/)).toBeNull();
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await screen.findByText("Hacer la compra")).toBeTruthy();

    // A week later, on the same weekday, it is no longer due.
    await chooseDay("21 de noviembre de 2026");
    expect(await screen.findByText("Sábado, 21 nov")).toBeTruthy();
    expect(screen.queryByText("Hacer la compra")).toBeNull();
  });

  test("a habit created from a past day starts today, and the screen goes there to show it (RF-06)", async () => {
    await renderApp();
    await chooseDay("10 de noviembre de 2026");

    await createFromMenu("Correr");
    expect(screen.queryByText(/^Empieza el/)).toBeNull();
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await screen.findByText("Hoy")).toBeTruthy();
    expect(await screen.findByText("Correr")).toBeTruthy();
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ name: "Correr", createdOn: TODAY }),
    ]);
  });

  test("the changes to a habit that has not started apply from the day it starts (RF-09)", async () => {
    const start = localDate("2026-11-14");
    await addHabit(
      db,
      habit("water", {
        name: "Beber agua",
        type: "quantitative",
        createdOn: start,
      }),
      version("water", {
        effectiveFrom: start,
        target: 2,
        unit: "L",
        increment: 0.25,
      }),
    );
    await renderApp();
    await chooseDay("16 de noviembre de 2026");

    await fireEvent(await screen.findByTestId("habit-water"), "longPress");
    await fireEvent.press(screen.getByLabelText("Editar"));
    expect(
      await screen.findByText(
        "Los cambios se aplican desde el 14 de noviembre de 2026",
      ),
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Cantidad"), "3");
    await pressHeaderButton("Guardar");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await listHabitVersions(db)).toEqual([
      version("water", {
        effectiveFrom: start,
        target: 3,
        unit: "L",
        increment: 0.25,
      }),
    ]);
  });

  test("the form of a habit that has not started, opened from the day it starts, does not say when the changes apply", async () => {
    const start = localDate("2026-11-14");
    await addHabit(
      db,
      habit("walk", { name: "Pasear", createdOn: start }),
      version("walk", { effectiveFrom: start }),
    );
    await renderApp();
    await chooseDay("14 de noviembre de 2026");

    await fireEvent(await screen.findByTestId("habit-walk"), "longPress");
    await fireEvent.press(screen.getByLabelText("Editar"));

    expect(await screen.findByDisplayValue("Pasear")).toBeTruthy();
    expect(screen.queryByText(/^Los cambios se aplican/)).toBeNull();
  });

  test("coming back to the app shows today again (RF-12)", async () => {
    const appBecomes = spyOnAppState();
    await addOnWeekday("thursday", "Solo jueves", 3);
    await renderApp();
    await chooseDay("10 de noviembre de 2026");
    expect(screen.getByText("Martes, 10 nov")).toBeTruthy();

    // Opening the Control Center is not leaving the app.
    await appBecomes("inactive");
    await appBecomes("active");
    expect(screen.getByText("Martes, 10 nov")).toBeTruthy();

    await appBecomes("background");
    await appBecomes("active");

    expect(screen.getByText("Hoy")).toBeTruthy();
    expect(await screen.findByText("Solo jueves")).toBeTruthy();
  });

  test("midnight leaves another day on screen, which may become today (RF-12)", async () => {
    await renderApp();
    await chooseDay("13 de noviembre de 2026");
    expect(screen.getByText("Viernes, 13 nov")).toBeTruthy();

    mockState.today = "2026-11-13";
    await act(async () => {
      jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    });

    // The day on screen has become the current one.
    expect(screen.getByText("Hoy")).toBeTruthy();

    await chooseDay("10 de noviembre de 2026");
    mockState.today = "2026-11-14";
    await act(async () => {
      jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    });

    expect(screen.getByText("Martes, 10 nov")).toBeTruthy();
  });
});
