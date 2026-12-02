import {
  LIST_ORDERS,
  nextListOrder,
  parseListOrder,
  sortInListOrder,
  type Labeled,
} from "./list-order";

const item = (name: string, color: Labeled["color"] = null): Labeled => ({
  name,
  color,
});
const namesOf = (items: readonly Labeled[]) => items.map((i) => i.name);

describe("nextListOrder (RF-65)", () => {
  test("goes from the usual order to color, to name and back to the usual one", () => {
    expect(nextListOrder("usual")).toBe("color");
    expect(nextListOrder("color")).toBe("name");
    expect(nextListOrder("name")).toBe("usual");
  });
});

describe("parseListOrder", () => {
  test("reads every order it writes", () => {
    for (const order of LIST_ORDERS) expect(parseListOrder(order)).toBe(order);
  });

  test("falls back to the usual order when there is nothing or it is not known", () => {
    expect(parseListOrder(null)).toBe("usual");
    expect(parseListOrder("size")).toBe("usual");
  });
});

describe("sortInListOrder", () => {
  test("leaves the usual order as it comes", () => {
    const items = [item("Correr", "red"), item("Agua"), item("Leer", "blue")];

    expect(namesOf(sortInListOrder(items, (i) => i, "usual"))).toEqual([
      "Correr",
      "Agua",
      "Leer",
    ]);
  });

  test("sorts by the palette, with the items without a color at the end", () => {
    const items = [
      item("Sin color"),
      item("Azul", "blue"),
      item("Rojo", "red"),
      item("Gris", "gray"),
      item("Lima", "lime"),
    ];

    expect(namesOf(sortInListOrder(items, (i) => i, "color"))).toEqual([
      "Rojo",
      "Lima",
      "Azul",
      "Gris",
      "Sin color",
    ]);
  });

  test("keeps the usual order between items of the same color", () => {
    const items = [
      item("Segundo", "teal"),
      item("Sin color"),
      item("Primero", "red"),
      item("Tercero", "teal"),
    ];

    expect(namesOf(sortInListOrder(items, (i) => i, "color"))).toEqual([
      "Primero",
      "Segundo",
      "Tercero",
      "Sin color",
    ]);
  });

  test("sorts by name with the Spanish rules: no case, no accents, ñ after n", () => {
    const items = [
      item("ñu"),
      item("Árbol"),
      item("nadar"),
      item("beber"),
      item("andar"),
      item("Oír"),
    ];

    expect(namesOf(sortInListOrder(items, (i) => i, "name"))).toEqual([
      "andar",
      "Árbol",
      "beber",
      "nadar",
      "ñu",
      "Oír",
    ]);
  });

  test("sorts the numbers in a name by their value", () => {
    const items = [item("Leer 10"), item("Leer 2")];

    expect(namesOf(sortInListOrder(items, (i) => i, "name"))).toEqual([
      "Leer 2",
      "Leer 10",
    ]);
  });

  test("keeps the usual order between items with the same name", () => {
    const items = [item("leer", "red"), item("Leer", "blue")];

    expect(sortInListOrder(items, (i) => i, "name")).toEqual(items);
  });

  test("does not change the list it is given", () => {
    const items = [item("b"), item("a")];

    sortInListOrder(items, (i) => i, "name");

    expect(namesOf(items)).toEqual(["b", "a"]);
  });
});
