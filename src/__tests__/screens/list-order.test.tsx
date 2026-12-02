// Tests of the screens: the icon that sorts the list of each page (RF-65).
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  TODAY,
  mockListOrders,
  db,
  renderApp,
  habitNames,
  doneNames,
  waitForTheMove,
} from "./harness";
import { fireEvent, screen } from "expo-router/testing-library";
import { Dimensions } from "react-native";
import { saveEntry } from "@/data/entries-repository";
import { addHabit } from "@/data/habits-repository";
import {
  habit,
  version,
  weeklyGoal,
  weeklyGoalVersion,
} from "@/data/testing/fixtures";
import { addWeeklyGoal } from "@/data/weekly-goals-repository";
import { localDate } from "@/domain/dates";
import type { TrackedColor } from "@/domain/tracked";
import { localTime } from "@/domain/times";

describe("the order of the lists (RF-65)", () => {
  // Created in this order, which is the order of the ties.
  async function addHabits() {
    await addColored("walk", "Pasear", "blue", "09:00");
    await addColored("read", "Leer", "red", "21:00");
    await addColored("water", "Beber agua", null, "08:00");
    await addColored("cook", "Cocinar", "red", null);
  }

  async function addColored(
    id: string,
    name: string,
    color: TrackedColor | null,
    time: string | null,
  ) {
    await addHabit(
      db,
      habit(id, { name, color }),
      version(id),
      time ? [{ id: `${id}-r`, habitId: id, time: localTime(time) }] : [],
    );
  }

  const pressOrder = (horizon = "habits") =>
    fireEvent.press(screen.getByTestId(`list-order-${horizon}`));

  test("each tap goes to the next order and sorts the list at once, without the pause", async () => {
    await addHabits();
    await renderApp();
    await screen.findByText("Pasear");

    // By the reminders: at 10:00, the overdue ones first, then the next one, then the rest.
    expect(screen.getByLabelText("Orden: por recordatorios")).toBeTruthy();
    expect(habitNames()).toEqual(["Beber agua", "Pasear", "Leer", "Cocinar"]);

    await pressOrder();
    expect(screen.getByLabelText("Orden: por color")).toBeTruthy();
    // Red before blue, the reminders between the reds, and the one without a color last.
    expect(habitNames()).toEqual(["Leer", "Cocinar", "Pasear", "Beber agua"]);

    await pressOrder();
    expect(screen.getByLabelText("Orden: alfabético")).toBeTruthy();
    expect(habitNames()).toEqual(["Beber agua", "Cocinar", "Leer", "Pasear"]);

    await pressOrder();
    expect(screen.getByLabelText("Orden: por recordatorios")).toBeTruthy();
    expect(habitNames()).toEqual(["Beber agua", "Pasear", "Leer", "Cocinar"]);
  });

  test("keeps the done habits in their group, sorted apart", async () => {
    await addHabits();
    await saveEntry(db, { id: "e1", habitId: "water", date: TODAY, value: 1 });
    await saveEntry(db, { id: "e2", habitId: "cook", date: TODAY, value: 1 });
    await renderApp();
    await screen.findByText("Pasear");

    await pressOrder();
    await pressOrder();

    expect(habitNames()).toEqual(["Leer", "Pasear", "Beber agua", "Cocinar"]);
    expect(doneNames()).toEqual(["Beber agua", "Cocinar"]);
  });

  test("a habit waiting to change group moves with the others when the order changes", async () => {
    await addHabits();
    await renderApp();
    await fireEvent.press(await screen.findByText("Beber agua"));

    // The habit is done, but the pause after the tap has not gone by.
    expect(doneNames()).toEqual([]);
    await pressOrder();

    expect(doneNames()).toEqual(["Beber agua"]);
    expect(habitNames()).toEqual(["Leer", "Cocinar", "Pasear", "Beber agua"]);
  });

  test("a habit that changes group goes where the chosen order puts it", async () => {
    await addHabits();
    await saveEntry(db, { id: "e1", habitId: "read", date: TODAY, value: 1 });
    await saveEntry(db, { id: "e2", habitId: "water", date: TODAY, value: 1 });
    mockListOrders.set("habits", "name");
    await renderApp();
    await screen.findByText("Pasear");
    expect(doneNames()).toEqual(["Beber agua", "Leer"]);

    await fireEvent.press(screen.getByText("Cocinar"));
    await waitForTheMove();

    expect(doneNames()).toEqual(["Beber agua", "Cocinar", "Leer"]);
  });

  test("the list opens in the order the device remembers, and a tap saves the next one", async () => {
    await addHabits();
    mockListOrders.set("habits", "color");
    await renderApp();
    await screen.findByText("Pasear");

    expect(screen.getByLabelText("Orden: por color")).toBeTruthy();
    expect(habitNames()).toEqual(["Leer", "Cocinar", "Pasear", "Beber agua"]);

    await pressOrder();

    expect(mockListOrders.get("habits")).toBe("name");
  });

  test("each page has its own order", async () => {
    const lastWeek = localDate("2026-11-02");
    for (const [id, name] of [
      ["run", "Correr"],
      ["call", "Llamar a casa"],
      ["fix", "Arreglar la bici"],
    ]) {
      await addWeeklyGoal(
        db,
        weeklyGoal(id, { name, firstWeek: lastWeek }),
        weeklyGoalVersion(id, { effectiveFrom: lastWeek }),
      );
    }
    await addHabits();
    await renderApp();
    await screen.findByText("Pasear");

    const width = Dimensions.get("window").width;
    await fireEvent.scroll(screen.getByTestId("horizon-pager"), {
      nativeEvent: {
        contentOffset: { x: width, y: 0 },
        contentSize: { width: width * 3, height: 600 },
        layoutMeasurement: { width, height: 600 },
      },
    });
    await screen.findByText("Esta semana");
    const goalNames = () =>
      screen
        .getAllByTestId(/^goal-/)
        .map((row) => row.props.accessibilityLabel as string);

    // The usual order of the week is the order of creation.
    expect(goalNames()).toEqual([
      "Correr",
      "Llamar a casa",
      "Arreglar la bici",
    ]);
    expect(screen.getByLabelText("Orden: por creación")).toBeTruthy();

    await pressOrder("weekly");
    await pressOrder("weekly");

    expect(goalNames()).toEqual([
      "Arreglar la bici",
      "Correr",
      "Llamar a casa",
    ]);
    expect(mockListOrders.get("weekly")).toBe("name");
    expect(mockListOrders.has("habits")).toBe(false);
    // The page of the habits is off screen, hidden from VoiceOver, but still in its order.
    expect(
      screen
        .getAllByTestId(/^habit-/, { includeHiddenElements: true })
        .map((row) => row.props.accessibilityLabel as string),
    ).toEqual(["Beber agua", "Pasear", "Leer", "Cocinar"]);
  });
});
