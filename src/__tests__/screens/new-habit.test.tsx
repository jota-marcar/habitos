// Tests of the screens: creating a habit.
// The harness goes first: it mocks the native modules before anything else loads them.
import {
  mockState,
  db,
  renderApp,
  openMenu,
  headerButtons,
  pressHeaderButton,
} from "./harness";
import { act, fireEvent, screen, waitFor } from "expo-router/testing-library";
import { Alert, ScrollView, StyleSheet, type AlertButton } from "react-native";
import {
  addHabit,
  listHabitVersions,
  listHabits,
} from "@/data/habits-repository";
import { listReminders } from "@/data/reminders-repository";
import { habit, version } from "@/data/testing/fixtures";
import { scheduledDaysFrom } from "@/domain/testing/schedule";

describe("new habit", () => {
  async function save() {
    await pressHeaderButton("Guardar");
  }

  async function openForm() {
    await renderApp();
    await openMenu();
    await fireEvent.press(screen.getByLabelText("Crear"));
  }

  test("creates a boolean habit with a reminder and goes back to the day (RF-06)", async () => {
    await openForm();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    await fireEvent.press(screen.getByLabelText("domingo"));
    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await fireEvent.press(screen.getByText("Añadir"));
    await save();

    const [saved] = await listHabits(db);
    expect(saved).toMatchObject({ name: "Meditar", type: "boolean" });
    expect(await listHabitVersions(db)).toEqual([
      expect.objectContaining({
        habitId: saved.id,
        scheduledDays: scheduledDaysFrom([0, 1, 2, 3, 4, 5]),
      }),
    ]);
    expect(await listReminders(db)).toEqual([
      expect.objectContaining({ habitId: saved.id, time: "08:30" }),
    ]);
    expect(screen).toHavePathname("/");
    expect(await screen.findByText("Meditar")).toBeTruthy();
  });

  test("creates a one-off habit, which hides the days and says which one it is (RF-06)", async () => {
    await openForm();

    await fireEvent.changeText(
      screen.getByLabelText("Nombre"),
      "Hacer la compra",
    );
    await fireEvent(
      screen.getByLabelText("Repetir cada semana"),
      "valueChange",
      false,
    );
    expect(screen.queryByLabelText("domingo")).toBeNull();
    expect(screen.getByText("Solo hoy")).toBeTruthy();
    await save();

    expect(await screen.findByText("Hacer la compra")).toBeTruthy();
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ recurring: false, createdOn: "2026-11-12" }),
    ]);
    // 2026-11-12 is a Thursday.
    expect(await listHabitVersions(db)).toEqual([
      expect.objectContaining({ scheduledDays: scheduledDaysFrom([3]) }),
    ]);
  });

  test("a form left open past midnight says the new day, the one it saves", async () => {
    await openForm();
    await fireEvent(
      screen.getByLabelText("Repetir cada semana"),
      "valueChange",
      false,
    );
    expect(screen.getByText("Solo hoy")).toBeTruthy();

    // Midnight comes within a day, whatever the time the test runs at.
    mockState.today = "2026-11-13";
    await act(async () => {
      jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    });

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Compra");
    expect(screen.getByText("Solo hoy")).toBeTruthy();
    await save();
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ createdOn: "2026-11-13" }),
    ]);
  });

  test("a recurring habit shows the days again, as they were", async () => {
    await openForm();

    await fireEvent.press(screen.getByLabelText("domingo"));
    const repeat = screen.getByLabelText("Repetir cada semana");
    await fireEvent(repeat, "valueChange", false);
    await fireEvent(repeat, "valueChange", true);

    expect(screen.queryByText("Solo hoy")).toBeNull();
    expect(screen.getByLabelText("domingo")).not.toBeChecked();
    expect(screen.getByLabelText("lunes")).toBeChecked();
  });

  test("saves the time of the picker left open (RF-22)", async () => {
    await openForm();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await save();

    expect(await listReminders(db)).toEqual([
      expect.objectContaining({ time: "08:30" }),
    ]);
  });

  test("does not save the time of a discarded picker (RF-22)", async () => {
    await openForm();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await fireEvent.press(screen.getByText("Descartar"));
    await save();

    expect(await listHabits(db)).toHaveLength(1);
    expect(await listReminders(db)).toEqual([]);
  });

  test("opens the colors from a button next to the name and closes them (RF-06)", async () => {
    await openForm();

    const colorButton = screen.getByRole("button", { name: "Color" });
    expect(colorButton).toHaveAccessibilityValue({ text: "Ninguno" });
    expect(colorButton).toBeCollapsed();
    expect(screen.queryByLabelText("Azul")).toBeNull();

    await fireEvent.press(colorButton);
    expect(colorButton).toBeExpanded();
    expect(screen.getByLabelText("Azul")).not.toBeChecked();

    await fireEvent.press(colorButton);
    expect(colorButton).toBeCollapsed();
    expect(screen.queryByLabelText("Azul")).toBeNull();
    expect(colorButton).toHaveAccessibilityValue({ text: "Ninguno" });

    // Going back to the name closes them, so that they do not stay under the keyboard.
    await fireEvent.press(colorButton);
    await fireEvent(screen.getByLabelText("Nombre"), "focus");
    expect(colorButton).toBeCollapsed();
  });

  test("gives the habit the color chosen last (RF-06)", async () => {
    await openForm();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(7);
    const colorButton = screen.getByRole("button", { name: "Color" });
    await fireEvent.press(colorButton);
    await fireEvent.press(screen.getByLabelText("Azul"));
    // Choosing a color closes them, and the button shows it.
    expect(screen.queryByLabelText("Azul")).toBeNull();
    expect(colorButton).toHaveAccessibilityValue({ text: "Azul" });

    await fireEvent.press(colorButton);
    expect(screen.getByLabelText("Azul")).toBeChecked();
    await fireEvent.press(screen.getByLabelText("Verde"));
    expect(colorButton).toHaveAccessibilityValue({ text: "Verde" });
    await fireEvent.press(colorButton);
    expect(screen.getByLabelText("Azul")).not.toBeChecked();
    expect(screen.getByLabelText("Verde")).toBeChecked();
    await save();

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ name: "Meditar", color: "green" }),
    ]);
    expect(
      await screen.findByTestId(/^color-dot-(?!.*-(right|left)$)/),
    ).toHaveStyle({
      borderColor: "#4ADE80",
    });
  });

  test("touching the chosen color leaves the habit without one (RF-06)", async () => {
    await openForm();

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
    const colorButton = screen.getByRole("button", { name: "Color" });
    await fireEvent.press(colorButton);
    await fireEvent.press(screen.getByLabelText("Azul"));
    await fireEvent.press(colorButton);
    await fireEvent.press(screen.getByLabelText("Azul"));
    expect(colorButton).toHaveAccessibilityValue({ text: "Ninguno" });
    await save();

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ name: "Meditar", color: null }),
    ]);
  });

  test("creates a quantitative habit with decimal amounts", async () => {
    await renderApp("/habits/new");

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Beber agua");
    await fireEvent.press(screen.getByText("Cantidad"));
    await fireEvent.changeText(screen.getByLabelText("Cantidad"), "2");
    await fireEvent.changeText(screen.getByLabelText("Unidad"), "L");
    await fireEvent.changeText(screen.getByLabelText("Incremento"), "0,25");
    await save();

    expect(await listHabitVersions(db)).toEqual([
      expect.objectContaining({ target: 2, unit: "L", increment: 0.25 }),
    ]);
  });

  test("creates a limit habit, which offers no reminders (RF-22, RF-64)", async () => {
    await renderApp("/habits/new");

    await fireEvent.changeText(screen.getByLabelText("Nombre"), "Dulces");
    expect(screen.getByText("Añadir recordatorio")).toBeTruthy();
    await fireEvent.press(screen.getByText("Límite"));
    expect(screen.queryByText("Añadir recordatorio")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Límite"), "3");
    await fireEvent.changeText(screen.getByLabelText("Unidad"), "dulces");
    await save();

    expect(await listHabits(db)).toEqual([
      expect.objectContaining({ name: "Dulces", type: "limit" }),
    ]);
    expect(await listHabitVersions(db)).toEqual([
      expect.objectContaining({ target: 3, unit: "dulces", increment: 1 }),
    ]);
    expect(await listReminders(db)).toEqual([]);
  });

  test("the fields stop at their limits while typing (RF-06)", async () => {
    await renderApp("/habits/new");
    const valueOf = (label: string) =>
      screen.getByLabelText(label).props.value as string;
    const type = (label: string, text: string) =>
      fireEvent.changeText(screen.getByLabelText(label), text);

    await type("Nombre", "a".repeat(41));
    expect(valueOf("Nombre")).toHaveLength(40);

    await fireEvent.press(screen.getByText("Cantidad"));
    await type("Unidad", "a".repeat(11));
    expect(valueOf("Unidad")).toHaveLength(10);

    await type("Cantidad", "999999");
    await type("Cantidad", "1000000");
    expect(valueOf("Cantidad")).toBe("999999");

    await type("Incremento", "5");
    await type("Incremento", "1000000");
    expect(valueOf("Incremento")).toBe("5");
  });

  test("an older amount above the maximum can be corrected digit by digit", async () => {
    await addHabit(
      db,
      habit("big", { name: "Pasos", type: "quantitative" }),
      version("big", { target: 20_000_000, unit: "p", increment: 30_000_000 }),
    );
    await renderApp("/habits/big/edit");
    const targetField = await screen.findByLabelText("Cantidad");
    const increment = screen.getByLabelText("Incremento");

    await fireEvent.changeText(targetField, "2000000");
    await fireEvent.changeText(increment, "3000000");

    expect(screen.getByLabelText("Cantidad").props.value).toBe("2000000");
    expect(screen.getByLabelText("Incremento").props.value).toBe("3000000");
  });

  describe("opening the reminder picker", () => {
    afterEach(() => {
      mockState.bottomInset = 0;
    });

    const layoutOf = (height: number) => ({
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height } },
    });
    const nextFrame = () =>
      act(async () => {
        jest.advanceTimersByTime(100);
      });

    /** Renders a form that is 700 pt tall on screen and 900 pt long, with the picker open. */
    async function openPicker() {
      // The ScrollView of the tests is a class whose methods are mocks.
      const { prototype } = ScrollView as unknown as {
        prototype: { scrollTo: () => void };
      };
      const scrollTo = jest.spyOn(prototype, "scrollTo");
      scrollTo.mockClear();
      await renderApp("/habits/new");
      const form = screen.getByTestId("habit-form");
      await fireEvent(form, "layout", layoutOf(700));
      await fireEvent(form, "contentSizeChange", 390, 900);
      await fireEvent.press(screen.getByText("Añadir recordatorio"));
      return { form, picker: screen.getByTestId("reminder-picker"), scrollTo };
    }

    test("scrolls the form to its end once the picker has its real height", async () => {
      const { form, picker, scrollTo } = await openPicker();

      // Its first layout has no height yet: scrolling now would stop short.
      await fireEvent(picker, "layout", layoutOf(0));
      await fireEvent(form, "contentSizeChange", 390, 960);
      await nextFrame();
      expect(scrollTo).not.toHaveBeenCalled();

      // The size of the form may arrive just after the height of the picker.
      await fireEvent(picker, "layout", layoutOf(216));
      await fireEvent(form, "contentSizeChange", 390, 1176);
      await nextFrame();
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ y: 476, animated: true });

      // Only then: other changes leave the form where the user puts it.
      await fireEvent(picker, "layout", layoutOf(220));
      await fireEvent(form, "contentSizeChange", 390, 1300);
      await nextFrame();
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    test("leaves a margin under the last buttons, above the home indicator", async () => {
      mockState.bottomInset = 34;
      const { form } = await openPicker();

      const { paddingBottom } = StyleSheet.flatten(
        form.props.contentContainerStyle,
      );

      // The home indicator and 16 pt more.
      expect(paddingBottom).toBe(50);
    });

    test("does not move the form when the picker is already in view", async () => {
      const { form, picker, scrollTo } = await openPicker();
      await fireEvent.scroll(form, {
        nativeEvent: { contentOffset: { x: 0, y: 500 } },
      });

      await fireEvent(picker, "layout", layoutOf(216));
      await fireEvent(form, "contentSizeChange", 390, 1176);
      await nextFrame();

      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  test("touching an amount selects it, so that typing replaces it", async () => {
    await renderApp("/habits/new");
    await fireEvent.press(screen.getByText("Cantidad"));

    for (const label of ["Cantidad", "Unidad", "Incremento"]) {
      expect(screen.getByLabelText(label)).toHaveProp(
        "selectTextOnFocus",
        true,
      );
    }
    // The name is not: touching it is usually to correct it.
    expect(screen.getByLabelText("Nombre")).not.toHaveProp("selectTextOnFocus");
  });

  test("the amounts are in boxes, so that they are seen as fields to change", async () => {
    await renderApp("/habits/new");
    await fireEvent.press(screen.getByText("Cantidad"));

    for (const label of ["Cantidad", "Unidad", "Incremento"]) {
      expect(screen.getByLabelText(label)).toHaveStyle({
        backgroundColor: "#27272A",
        textAlign: "right",
      });
    }
    // The name takes the whole row: it is already seen as a field.
    expect(screen.getByLabelText("Nombre")).not.toHaveStyle({
      backgroundColor: "#27272A",
    });
  });

  test("the unit example is a whole word, so that it reads at a glance", async () => {
    await renderApp("/habits/new");
    await fireEvent.press(screen.getByText("Cantidad"));

    expect(screen.getByLabelText("Cantidad")).toHaveProp("placeholder", "2");
    expect(screen.getByLabelText("Unidad")).toHaveProp("placeholder", "litros");
  });

  test("shows the errors next to their fields and saves nothing", async () => {
    await renderApp("/habits/new");

    await fireEvent.press(screen.getByText("Cantidad"));
    await fireEvent.changeText(
      screen.getByLabelText("Unidad"),
      "litros de agua",
    );
    for (const day of [
      "lunes",
      "martes",
      "miércoles",
      "jueves",
      "viernes",
      "sábado",
      "domingo",
    ]) {
      await fireEvent.press(screen.getByLabelText(day));
    }
    await save();

    expect(screen.getByText("Escribe un nombre.")).toBeTruthy();
    expect(
      screen.getByText("La cantidad debe ser un número mayor que 0."),
    ).toBeTruthy();
    expect(screen.getByText("Elige al menos un día.")).toBeTruthy();
    expect(await listHabits(db)).toEqual([]);
    expect(screen).toHavePathname("/habits/new");
  });

  test("does not add the same reminder time twice (RF-22)", async () => {
    await renderApp("/habits/new");

    for (let i = 0; i < 2; i++) {
      await fireEvent.press(screen.getByText("Añadir recordatorio"));
      await fireEvent.press(screen.getByTestId("reminder-picker"));
      await fireEvent.press(screen.getByText("Añadir"));
    }

    expect(screen.getByText("Ya hay un recordatorio a esa hora.")).toBeTruthy();
    expect(screen.getAllByText("08:30")).toHaveLength(1);

    await fireEvent.press(screen.getByText("Descartar"));
    expect(screen.queryByText("Ya hay un recordatorio a esa hora.")).toBeNull();
  });

  test("removes a reminder", async () => {
    await renderApp("/habits/new");

    await fireEvent.press(screen.getByText("Añadir recordatorio"));
    await fireEvent.press(screen.getByTestId("reminder-picker"));
    await fireEvent.press(screen.getByText("Añadir"));
    await fireEvent.press(
      screen.getByLabelText("Quitar el recordatorio de las 08:30"),
    );

    expect(screen.queryByText("08:30")).toBeNull();
  });

  test("the header has native buttons, with save highlighted (INC-11)", async () => {
    await openForm();

    const { left, right } = headerButtons();
    expect(left).toEqual([
      expect.objectContaining({
        accessibilityLabel: "Cancelar",
        sfSymbolName: "xmark",
      }),
    ]);
    expect(right).toEqual([
      expect.objectContaining({
        accessibilityLabel: "Guardar",
        sfSymbolName: "checkmark",
        variant: "prominent",
      }),
    ]);
  });

  test("cancel without changes goes back to the day without asking", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    await openForm();

    await pressHeaderButton("Cancelar");

    expect(alert).not.toHaveBeenCalled();
    expect(screen).toHavePathname("/");
  });

  describe("with changes (RF-52)", () => {
    async function pressDialogButton(alert: jest.SpyInstance, label: string) {
      const buttons = alert.mock.lastCall?.[2] as AlertButton[];
      await act(async () => {
        buttons.find((b) => b.text === label)?.onPress?.();
      });
    }

    test("cancel asks first, and keeping on editing loses nothing", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await openForm();
      await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");

      await pressHeaderButton("Cancelar");

      expect(alert).toHaveBeenCalledTimes(1);
      expect(alert.mock.lastCall?.[0]).toBe("¿Descartar los cambios?");
      expect(screen).toHavePathname("/habits/new");

      await pressDialogButton(alert, "Seguir editando");

      expect(screen).toHavePathname("/habits/new");
      expect(screen.getByLabelText("Nombre").props.value).toBe("Meditar");
    });

    test("discarding goes back to the day without saving", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await openForm();
      await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
      await pressHeaderButton("Cancelar");

      await pressDialogButton(alert, "Descartar");

      expect(screen).toHavePathname("/");
      expect(await listHabits(db)).toEqual([]);
    });

    test("an open reminder picker counts as a change", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await openForm();
      await fireEvent.press(screen.getByText("Añadir recordatorio"));

      await pressHeaderButton("Cancelar");

      expect(alert).toHaveBeenCalledTimes(1);
      expect(screen).toHavePathname("/habits/new");
    });

    test("undoing the change by hand no longer asks", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await openForm();
      await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");
      await fireEvent.changeText(screen.getByLabelText("Nombre"), "");

      await pressHeaderButton("Cancelar");

      expect(alert).not.toHaveBeenCalled();
      expect(screen).toHavePathname("/");
    });

    test("saving closes the form without asking", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      await openForm();
      await fireEvent.changeText(screen.getByLabelText("Nombre"), "Meditar");

      await pressHeaderButton("Guardar");

      await waitFor(() => expect(screen).toHavePathname("/"));
      expect(alert).not.toHaveBeenCalled();
      expect((await listHabits(db)).map((h) => h.name)).toEqual(["Meditar"]);
    });
  });
});
