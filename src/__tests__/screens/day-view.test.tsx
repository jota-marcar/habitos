// Tests of the screens: the day view and the menu.
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockState,
  mockSync,
  mockHaptics,
  db,
  renderApp,
  drag,
  layOutMenu,
  spyOnAppState,
  openMenu,
  habitNames,
  doneNames,
  waitForTheMove,
  addBoolean,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { listEntries, saveEntry } from "@/data/entries-repository";
import { addHabit } from "@/data/habits-repository";
import { habit, version } from "@/data/testing/fixtures";
import { scheduledDaysFrom } from "@/domain/testing/schedule";
import { localTime } from "@/domain/times";
import { SETTLE_DELAY_MS } from "@/ui/use-tracked-page";

describe("day view", () => {
  test("shows Hoy and explains how to create the first habit and open the calendar (RF-30)", async () => {
    await renderApp();

    expect(await screen.findByText("Todavía no tienes hábitos.")).toBeTruthy();
    expect(
      screen.getByText(
        "Desliza desde abajo para crear uno y desde arriba para abrir el calendario.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Hoy")).toBeTruthy();
  });

  test("lists the habits of the day with the progress of the quantitative ones (RF-13)", async () => {
    await addBoolean("walk", "Pasear");
    await addHabit(
      db,
      habit("water", { name: "Beber agua", type: "quantitative" }),
      version("water", { target: 2, unit: "L", increment: 0.25 }),
    );
    await addHabit(
      db,
      habit("sunday", { name: "Solo domingos" }),
      version("sunday", { scheduledDays: scheduledDaysFrom([6]) }),
    );

    await renderApp();

    expect(await screen.findByText("Pasear")).toBeTruthy();
    expect(screen.getByText("Beber agua")).toBeTruthy();
    expect(screen.getByText("0 / 2 L")).toBeTruthy();
    expect(screen.queryByText("Solo domingos")).toBeNull();
  });

  test("the habits of the list are a touch larger than the body text, and the date larger still", async () => {
    await addHabit(
      db,
      habit("water", { name: "Beber agua", type: "quantitative" }),
      version("water", { target: 2, unit: "L", increment: 0.25 }),
    );
    await renderApp();

    expect(await screen.findByText("Beber agua")).toHaveStyle({ fontSize: 18 });
    expect(screen.getByText("0 / 2 L")).toHaveStyle({ fontSize: 18 });
    expect(screen.getByText("Hoy")).toHaveStyle({ fontSize: 20 });
  });

  test("shows a circle with the color of each habit, filled up to its progress (RF-13)", async () => {
    await addHabit(
      db,
      habit("read", { name: "Leer", color: "teal" }),
      version("read"),
    );
    await addHabit(
      db,
      habit("water", {
        name: "Beber agua",
        type: "quantitative",
        color: "blue",
      }),
      version("water", { target: 2, unit: "L", increment: 0.25 }),
    );
    await addBoolean("walk", "Pasear");
    await saveEntry(db, { id: "e1", habitId: "read", date: TODAY, value: 1 });
    await saveEntry(db, {
      id: "e2",
      habitId: "water",
      date: TODAY,
      value: 0.5,
    });
    await renderApp();
    await screen.findByText("Leer");

    // Done: full.
    expect(screen.getByTestId("color-dot-read")).toHaveStyle({
      borderColor: "#2DD4BF",
    });
    expect(screen.getByTestId("color-dot-read-left")).toHaveStyle({
      transform: [{ rotate: "180deg" }],
    });
    // A quarter of the goal: a quarter of the circle.
    expect(screen.getByTestId("color-dot-water-right")).toHaveStyle({
      transform: [{ rotate: "90deg" }],
    });
    expect(screen.getByTestId("color-dot-water-left")).toHaveStyle({
      transform: [{ rotate: "0deg" }],
    });
    // A habit without a color has no circle, only its room, so that the names line up.
    expect(screen.queryByTestId("color-dot-walk")).toBeNull();
    expect(screen.getByTestId("no-color-walk")).not.toHaveStyle({
      borderWidth: 1.5,
    });
    // The circles are not rows of the list.
    expect(habitNames()).toEqual(["Beber agua", "Pasear", "Leer"]);
  });

  test("a day with no colored habit has no dots (RF-13)", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();
    await screen.findByText("Pasear");

    expect(screen.queryByTestId(/^color-dot-/)).toBeNull();
    expect(screen.queryByTestId(/^no-color-/)).toBeNull();
  });

  test("says when no habit is due today", async () => {
    await addHabit(
      db,
      habit("sunday", { name: "Solo domingos" }),
      version("sunday", { scheduledDays: scheduledDaysFrom([6]) }),
    );

    await renderApp();

    expect(await screen.findByText("Hoy no toca ningún hábito.")).toBeTruthy();
  });

  test("marks and unmarks a boolean habit, dimmed when done (RF-13, RF-14)", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();
    const row = await screen.findByTestId("habit-walk");
    expect(row).not.toBeChecked();
    expect(screen.getByTestId("fade-walk")).toHaveStyle({ opacity: 1 });

    await fireEvent.press(row);

    expect(await screen.findByRole("checkbox", { checked: true })).toBeTruthy();
    expect(screen.getByTestId("fade-walk")).toHaveStyle({ opacity: 0.4 });
    expect(await listEntries(db, TODAY, TODAY)).toEqual([
      expect.objectContaining({ habitId: "walk", value: 1 }),
    ]);

    await fireEvent.press(screen.getByTestId("habit-walk"));

    expect(
      await screen.findByRole("checkbox", { checked: false }),
    ).toBeTruthy();
    expect(screen.getByTestId("fade-walk")).toHaveStyle({ opacity: 1 });
    expect(await listEntries(db, TODAY, TODAY)).toEqual([
      expect.objectContaining({ habitId: "walk", value: 0 }),
    ]);
  });

  test("adds the increment to a quantitative habit until it is done (RF-15, RF-16)", async () => {
    await addHabit(
      db,
      habit("water", { name: "Beber agua", type: "quantitative" }),
      version("water", { target: 0.5, unit: "L", increment: 0.25 }),
    );
    await renderApp();

    await fireEvent.press(await screen.findByTestId("habit-water"));
    expect(await screen.findByText("0,25 / 0,5 L")).toBeTruthy();
    expect(screen.getByTestId("fade-water")).toHaveStyle({ opacity: 1 });

    await fireEvent.press(screen.getByTestId("habit-water"));
    expect(await screen.findByText("0,5 / 0,5 L")).toBeTruthy();
    expect(screen.getByTestId("fade-water")).toHaveStyle({ opacity: 0.4 });

    await fireEvent.press(screen.getByTestId("habit-water"));
    expect(await screen.findByText("0,75 / 0,5 L")).toBeTruthy();
  });

  test("a tap is felt: a tick for each change and the success of iOS when it is done", async () => {
    await addHabit(
      db,
      habit("water", { name: "Beber agua", type: "quantitative" }),
      version("water", { target: 0.5, unit: "L", increment: 0.25 }),
    );
    await addBoolean("walk", "Pasear");
    await renderApp();
    mockHaptics.length = 0;

    await fireEvent.press(await screen.findByTestId("habit-water"));
    await screen.findByText("0,25 / 0,5 L");
    await fireEvent.press(screen.getByTestId("habit-water"));
    await screen.findByText("0,5 / 0,5 L");
    await fireEvent.press(screen.getByTestId("habit-water"));
    await screen.findByText("0,75 / 0,5 L");
    await fireEvent.press(screen.getByTestId("habit-walk"));
    await screen.findByRole("checkbox", { checked: true });
    await fireEvent.press(screen.getByTestId("habit-walk"));
    await screen.findByRole("checkbox", { checked: false });

    expect(mockHaptics).toEqual([
      "selection",
      "notification:success",
      "selection",
      "notification:success",
      "selection",
    ]);
  });

  test("a limit habit counts down what is available, stays pending and warns once exceeded (RF-13, RF-39, RF-64)", async () => {
    await addHabit(
      db,
      habit("sweets", { name: "Dulces", type: "limit" }),
      version("sweets", { target: 2, unit: "dulces", increment: 1 }),
    );
    await renderApp();
    expect(await screen.findByText("2 / 2 dulces")).toBeTruthy();
    mockHaptics.length = 0;

    await fireEvent.press(screen.getByTestId("habit-sweets"));
    await screen.findByText("1 / 2 dulces");
    await fireEvent.press(screen.getByTestId("habit-sweets"));
    await screen.findByText("0 / 2 dulces");
    // Reaching the limit does not do it: the day is not over.
    expect(screen.getByTestId("fade-sweets")).toHaveStyle({ opacity: 1 });
    await fireEvent.press(screen.getByTestId("habit-sweets"));
    expect(await screen.findByText("+1 / 2 dulces")).toBeTruthy();

    expect(mockHaptics).toEqual([
      "selection",
      "selection",
      "notification:warning",
    ]);
    expect(await listEntries(db, TODAY, TODAY)).toEqual([
      expect.objectContaining({ habitId: "sweets", value: 3 }),
    ]);
  });

  test("holding a habit is felt like a context menu of iOS", async () => {
    await addBoolean("walk", "Pasear");
    await renderApp();
    mockHaptics.length = 0;

    await fireEvent(await screen.findByTestId("habit-walk"), "longPress");

    expect(mockHaptics).toEqual(["impact:light"]);
  });

  test("moves a habit that is done to the done group after a pause in the taps (RF-12)", async () => {
    await addBoolean("read", "Leer", "22:00");
    await addBoolean("walk", "Pasear", "08:00");
    await addBoolean("none", "Sin hora");
    await renderApp();
    await screen.findByText("Pasear");
    expect(habitNames()).toEqual(["Pasear", "Leer", "Sin hora"]);

    await fireEvent.press(screen.getByTestId("habit-walk"));

    // It is marked at once, but stays in its place for a moment.
    expect(await screen.findByRole("checkbox", { checked: true })).toBeTruthy();
    expect(habitNames()).toEqual(["Pasear", "Leer", "Sin hora"]);
    expect(doneNames()).toEqual([]);

    await waitForTheMove(SETTLE_DELAY_MS - 1);
    expect(doneNames()).toEqual([]);

    await waitForTheMove(1);
    expect(habitNames()).toEqual(["Leer", "Sin hora", "Pasear"]);
    expect(doneNames()).toEqual(["Pasear"]);
  });

  test("draws a thin line over the done group when both groups have habits (RF-12)", async () => {
    await addBoolean("read", "Leer", "22:00");
    await addBoolean("walk", "Pasear", "08:00");
    await renderApp();
    await screen.findByText("Pasear");
    const order = () =>
      screen
        .getAllByTestId(/^habit-|^day-habits-(gap|group-line)$/)
        .map((item) => item.props.testID as string);

    // Nothing done: no line.
    expect(screen.queryByTestId("day-habits-group-line")).toBeNull();

    // A done habit, with a pending one above: the line goes right over it.
    await fireEvent.press(screen.getByTestId("habit-walk"));
    await waitForTheMove();
    expect(order()).toEqual([
      "habit-read",
      "day-habits-gap",
      "day-habits-group-line",
      "habit-walk",
    ]);

    // Everything done: nothing above to separate it from.
    await fireEvent.press(screen.getByTestId("habit-read"));
    await waitForTheMove();
    expect(doneNames()).toEqual(["Pasear", "Leer"]);
    expect(screen.queryByTestId("day-habits-group-line")).toBeNull();
  });

  test("still sorts the day if a synchronization overtakes the read (RF-12)", async () => {
    await addBoolean("read", "Leer", "22:00");
    await addBoolean("walk", "Pasear", "08:00");
    const appBecomes = spyOnAppState();
    await renderApp();
    await screen.findByText("Pasear");
    await fireEvent.press(screen.getByTestId("habit-walk"));
    await screen.findByRole("checkbox", { checked: true });

    await appBecomes("background");
    await appBecomes("active", () =>
      mockSync.listeners.forEach((listener) => listener()),
    );

    await waitFor(() => expect(doneNames()).toEqual(["Pasear"]));
  });

  test("keeps the view of a habit that changes group, so that it can slide (RF-12)", async () => {
    await addBoolean("read", "Leer", "22:00");
    await addBoolean("walk", "Pasear", "08:00");
    await renderApp();
    const row = await screen.findByTestId("habit-walk");

    await fireEvent.press(row);
    await waitForTheMove();
    expect(doneNames()).toEqual(["Pasear"]);
    expect(screen.getByTestId("habit-walk")).toBe(row);

    await fireEvent.press(screen.getByTestId("habit-walk"));
    await waitForTheMove();
    expect(doneNames()).toEqual([]);
    expect(screen.getByTestId("habit-walk")).toBe(row);
  });

  test("keeps every habit in its place while the taps go on (RF-12)", async () => {
    await addBoolean("read", "Leer", "22:00");
    await addBoolean("walk", "Pasear", "08:00");
    await renderApp();
    await screen.findByText("Pasear");

    await fireEvent.press(screen.getByTestId("habit-walk"));
    await waitForTheMove(SETTLE_DELAY_MS - 100);
    await fireEvent.press(screen.getByTestId("habit-read"));
    await waitForTheMove(SETTLE_DELAY_MS - 100);

    // The second tap started the pause again, so nothing has moved yet.
    expect(doneNames()).toEqual([]);

    await waitForTheMove(100);
    expect(doneNames()).toEqual(["Pasear", "Leer"]);
  });

  test("puts the habit among the done ones by its reminders (RF-12)", async () => {
    const appBecomes = spyOnAppState();
    await addBoolean("late", "Tarde", "21:00");
    await addBoolean("early", "Pronto", "11:00");
    await addBoolean("noon", "Mediodía", "12:00");
    await renderApp();
    await screen.findByText("Pronto");
    await fireEvent.press(screen.getByTestId("habit-late"));
    await fireEvent.press(screen.getByTestId("habit-early"));
    await appBecomes("background");
    await appBecomes("active");
    expect(doneNames()).toEqual(["Pronto", "Tarde"]);

    await fireEvent.press(screen.getByTestId("habit-noon"));
    await waitForTheMove();

    expect(doneNames()).toEqual(["Pronto", "Mediodía", "Tarde"]);
  });

  test("today puts the overdue habits first, then the others by their next reminder (RF-12)", async () => {
    // The clock of the tests says 10:00.
    await addHabit(
      db,
      habit("water", { name: "Beber agua" }),
      version("water"),
      [
        { id: "water-r1", habitId: "water", time: localTime("08:00") },
        { id: "water-r2", habitId: "water", time: localTime("12:00") },
      ],
    );
    await addBoolean("read", "Leer", "11:00");
    await addBoolean("meditate", "Meditar", "09:00");
    await addBoolean("none", "Sin hora");
    await renderApp();
    await screen.findByText("Leer");

    expect(habitNames()).toEqual(["Meditar", "Leer", "Beber agua", "Sin hora"]);
  });

  test("moves a habit that is undone back to the pending group after the pause (RF-12)", async () => {
    await addBoolean("read", "Leer");
    await addBoolean("walk", "Pasear");
    await renderApp();
    await fireEvent.press(await screen.findByTestId("habit-walk"));
    await waitForTheMove();
    expect(doneNames()).toEqual(["Pasear"]);

    await fireEvent.press(screen.getByTestId("habit-walk"));

    expect(
      await screen.findByRole("checkbox", { checked: false, name: "Pasear" }),
    ).toBeTruthy();
    expect(doneNames()).toEqual(["Pasear"]);

    await waitForTheMove();
    expect(habitNames()).toEqual(["Leer", "Pasear"]);
    expect(doneNames()).toEqual([]);
  });

  test("moves on to the new day at midnight while the app stays open (RF-12)", async () => {
    await addHabit(
      db,
      habit("thursday", { name: "Solo jueves" }),
      version("thursday", { scheduledDays: scheduledDaysFrom([3]) }),
    );
    await addHabit(
      db,
      habit("friday", { name: "Solo viernes" }),
      version("friday", { scheduledDays: scheduledDaysFrom([4]) }),
    );
    await renderApp();
    expect(await screen.findByText("Solo jueves")).toBeTruthy();
    expect(screen.queryByText("Solo viernes")).toBeNull();

    // Midnight comes within a day, whatever the time the test runs at.
    mockState.today = "2026-11-13";
    await act(async () => {
      jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    });

    expect(await screen.findByText("Solo viernes")).toBeTruthy();
    expect(screen.queryByText("Solo jueves")).toBeNull();
    expect(screen.getByText("Hoy")).toBeTruthy();
  });
});

describe("menu", () => {
  test("is hidden until it is pulled up from the strip (RF-32)", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    expect(screen.queryByLabelText("Crear")).toBeNull();

    await layOutMenu();
    await drag("menu-strip", -20);
    expect(screen.queryByLabelText("Crear")).toBeNull();

    await openMenu();
    await fireEvent.press(screen.getByLabelText("Crear"));

    expect(screen).toHavePathname("/habits/new");
  });

  test("closes when touching outside", async () => {
    await renderApp();
    await openMenu();

    await fireEvent.press(screen.getByLabelText("Cerrar el menú"));

    expect(screen.queryByLabelText("Crear")).toBeNull();
  });

  test("closes when dragged down", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await openMenu();

    await layOutMenu();
    await drag("menu-drag", 10, 50);
    expect(screen.getByLabelText("Crear")).toBeTruthy();

    await layOutMenu();
    await drag("menu-drag", 200, 800);
    expect(screen.queryByLabelText("Crear")).toBeNull();
  });
});
