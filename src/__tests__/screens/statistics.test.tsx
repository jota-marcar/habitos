// Tests of the screens: the statistics (RF-66 to RF-70).
// The harness goes first: it mocks the native modules before anything else loads them.
import { db, openMenu, renderApp } from "./harness";
import { fireEvent, screen, within } from "expo-router/testing-library";
import { saveEntry } from "@/data/entries-repository";
import { addHabit } from "@/data/habits-repository";
import { habit, version } from "@/data/testing/fixtures";
import { addDays, localDate } from "@/domain/dates";
import type { Habit, HabitVersion } from "@/domain/habits";
import { scheduledDaysFrom } from "@/domain/testing/schedule";

// The fixtures start on Sunday 1 November and today is Thursday 12: 11 finished days.
const FIRST_DAY = localDate("2026-11-01");

async function add(
  id: string,
  overrides: Partial<Habit> = {},
  config: Partial<HabitVersion> = {},
) {
  const created = habit(id, { name: id, ...overrides });
  await addHabit(
    db,
    created,
    version(id, { effectiveFrom: created.createdOn, ...config }),
    [],
  );
}

/** Marks a boolean habit done on `count` days in a row from `from`. */
async function markDays(habitId: string, from: string, count: number) {
  for (let i = 0; i < count; i++) {
    const date = addDays(localDate(from), i);
    await saveEntry(db, { id: `${habitId}-${date}`, habitId, date, value: 1 });
  }
}

const overallRate = () =>
  screen.getByTestId("overall-rate").props.accessibilityLabel as string;

/** The names of the habits of the list, from top to bottom. */
const listedNames = () =>
  screen
    .queryAllByTestId(/^statistics-habit-/)
    .map((row) => row.props.accessibilityLabel as string);

describe("statistics", () => {
  test("the menu opens them (RF-66)", async () => {
    await renderApp();
    await screen.findByText("Todavía no tienes hábitos.");
    await openMenu();

    await fireEvent.press(screen.getByLabelText("Estadísticas"));

    expect(screen).toHavePathname("/statistics");
  });

  test("without habits, they say so and how to create one (RF-69)", async () => {
    await renderApp("/statistics");

    expect(await screen.findByText("Todavía no tienes hábitos.")).toBeTruthy();
    expect(screen.getByText(/desliza desde abajo/)).toBeTruthy();
    expect(screen.queryByText("30 días")).toBeNull();
  });

  test("without finished days, there is no rate yet (RF-67)", async () => {
    await add("Leer", { createdOn: localDate("2026-11-12") });
    await renderApp("/statistics");

    expect(await screen.findByText("Aún no hay días terminados.")).toBeTruthy();
    expect(screen.queryByTestId("overall-rate")).toBeNull();
  });

  test("show the rate of every habit and the list from the lowest rate (RF-67, RF-69)", async () => {
    await add("Leer", { color: "red" });
    await add("Correr", { color: "blue", archivedOn: localDate("2026-11-10") });
    await add("Comprar", {
      createdOn: localDate("2026-11-05"),
      recurring: false,
    });
    await markDays("Leer", FIRST_DAY, 11);
    await markDays("Comprar", "2026-11-05", 1);
    await renderApp("/statistics");

    // Leer, 11 of 11; Correr, 0 of 9, until the day before it was archived, on which it had
    // nothing; and Comprar, 1 of 1, which is not listed.
    expect(await screen.findByText("57 %")).toBeTruthy();
    expect(screen.getByText("12 de 21")).toBeTruthy();
    expect(listedNames()).toEqual(["Correr", "Leer"]);
    // An archived habit says so.
    expect(
      within(screen.getByTestId("statistics-habit-Correr")).getByText(
        "archivado",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("statistics-habit-Leer")).queryByText(
        "archivado",
      ),
    ).toBeNull();
  });

  test("a color shows only its habits, and touching it again shows them all (RF-69)", async () => {
    await add("Leer", { color: "red" });
    await add("Correr", { color: "blue" });
    await add("Meditar");
    await markDays("Leer", FIRST_DAY, 11);
    await renderApp("/statistics");
    await screen.findByTestId("overall-rate");

    expect(overallRate()).toBe("33 %, 11 de 33");
    // Only the colors that some habit has, in the order of the palette.
    expect(
      screen.getAllByRole("checkbox").map((c) => c.props.accessibilityLabel),
    ).toEqual(["Rojo", "Azul"]);

    await fireEvent.press(screen.getByLabelText("Rojo"));

    expect(overallRate()).toBe("100 %, 11 de 11");
    expect(listedNames()).toEqual(["Leer"]);
    expect(screen.getByLabelText("Rojo").props.accessibilityState).toEqual({
      checked: true,
    });

    await fireEvent.press(screen.getByLabelText("Azul"));

    expect(overallRate()).toBe("0 %, 0 de 11");

    await fireEvent.press(screen.getByLabelText("Azul"));

    expect(overallRate()).toBe("33 %, 11 de 33");
    expect(listedNames()).toEqual(["Correr", "Meditar", "Leer"]);
  });

  test("without colors, there is no row of colors", async () => {
    await add("Leer");
    await renderApp("/statistics");
    await screen.findByTestId("overall-rate");

    expect(screen.queryAllByRole("checkbox")).toEqual([]);
  });

  test("the period goes from the last 30 days to everything (RF-68)", async () => {
    // Since 1 August, done only in August: the last 30 days start on 13 October.
    await add("Leer", { createdOn: localDate("2026-08-01") });
    await markDays("Leer", "2026-08-01", 31);
    await renderApp("/statistics");
    await screen.findByTestId("overall-rate");

    expect(overallRate()).toBe("0 %, 0 de 30");
    expect(
      screen.getByRole("radio", { name: "30 días" }).props.accessibilityState,
    ).toEqual({ checked: true });

    // From 14 August: the last 18 days of August.
    await fireEvent.press(screen.getByText("90 días"));
    expect(overallRate()).toBe("20 %, 18 de 90");

    // From 1 August to 11 November: 103 days.
    await fireEvent.press(screen.getByText("Todo"));
    expect(overallRate()).toBe("30 %, 31 de 103");
  });

  test("a color with no habits in the new period goes back to all of them (RF-69)", async () => {
    await add("Leer", { color: "red" });
    await add("Correr", {
      color: "green",
      createdOn: localDate("2026-08-01"),
      archivedOn: localDate("2026-09-01"),
    });
    await renderApp("/statistics");
    await screen.findByTestId("overall-rate");
    await fireEvent.press(screen.getByText("Todo"));
    await fireEvent.press(screen.getByLabelText("Verde"));
    expect(listedNames()).toEqual(["Correr"]);

    await fireEvent.press(screen.getByText("30 días"));

    expect(screen.queryByLabelText("Verde")).toBeNull();
    expect(listedNames()).toEqual(["Leer"]);

    // It does not come back with the period that had it.
    await fireEvent.press(screen.getByText("Todo"));

    expect(listedNames()).toEqual(["Correr", "Leer"]);
    expect(screen.getByLabelText("Verde").props.accessibilityState).toEqual({
      checked: false,
    });
  });

  test("touching a habit opens its detail, with a bar for each day of the week (RF-70)", async () => {
    // On Mondays and Wednesdays: 2 and 9, and 4 and 11 of November.
    await add(
      "Correr",
      { color: "teal" },
      { scheduledDays: scheduledDaysFrom([0, 2]) },
    );
    await markDays("Correr", "2026-11-02", 1);
    await markDays("Correr", "2026-11-04", 1);
    await markDays("Correr", "2026-11-11", 1);
    await renderApp("/statistics");
    await screen.findByTestId("overall-rate");

    await fireEvent.press(screen.getByTestId("statistics-habit-Correr"));

    const detail = within(screen.getByTestId("habit-detail"));
    expect(detail.getByText("Correr")).toBeTruthy();
    expect(detail.getByText("75 %")).toBeTruthy();
    expect(detail.getByText("3 de 4")).toBeTruthy();
    expect(detail.getByLabelText("lunes: 50 %, 1 de 2")).toBeTruthy();
    expect(detail.getByLabelText("miércoles: 100 %, 2 de 2")).toBeTruthy();
    // A day of the week with no due days is left empty.
    expect(detail.getByLabelText("martes: no tocaba ningún día")).toBeTruthy();
    expect(screen.getByTestId("weekday-bar-fill-0").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ height: "50%" })]),
    );
    expect(screen.getByTestId("weekday-bar-fill-1").props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ height: "0%" })]),
    );
  });
});
