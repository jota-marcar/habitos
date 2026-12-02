import Storage from "expo-sqlite/kv-store";

import { readListOrder, saveListOrder } from "./list-order-store";

jest.mock("expo-sqlite/kv-store", () => ({
  __esModule: true,
  default: { getItemSync: jest.fn(), setItem: jest.fn() },
}));

let warn: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(Storage.setItem).mockResolvedValue(undefined);
  warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  warn.mockRestore();
});

describe("readListOrder", () => {
  test("reads the order of each page apart (RF-65)", () => {
    jest
      .mocked(Storage.getItemSync)
      .mockImplementation((key: string) =>
        key === "listOrder.weekly" ? "name" : null,
      );

    expect(readListOrder("weekly")).toBe("name");
    expect(readListOrder("habits")).toBe("usual");
  });

  test("goes back to the usual order if it cannot be read", () => {
    jest.mocked(Storage.getItemSync).mockImplementation(() => {
      throw new Error("locked");
    });

    expect(readListOrder("habits")).toBe("usual");
    expect(warn).toHaveBeenCalled();
  });
});

describe("saveListOrder", () => {
  test("saves the order of the page", async () => {
    await saveListOrder("longTerm", "color");

    expect(Storage.setItem).toHaveBeenCalledWith("listOrder.longTerm", "color");
  });

  test("does not fail if it cannot be saved", async () => {
    jest.mocked(Storage.setItem).mockRejectedValue(new Error("full"));

    await expect(saveListOrder("habits", "name")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});
