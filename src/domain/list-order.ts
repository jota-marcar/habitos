// How a page sorts its list within each group (RF-65): in the usual order of the page, by color
// or by name. The icon next to the title goes from one to the next, and each page remembers its
// own.

import { TRACKED_COLORS, type TrackedColor } from "./tracked";

/** The orders of a list, in the order the icon goes through them (RF-65). */
export const LIST_ORDERS = ["usual", "color", "name"] as const;

export type ListOrder = (typeof LIST_ORDERS)[number];

/** The order the icon goes to from `order`: after the last one, the first one again. */
export function nextListOrder(order: ListOrder): ListOrder {
  return LIST_ORDERS[(LIST_ORDERS.indexOf(order) + 1) % LIST_ORDERS.length];
}

/** The order with the key `text`, or the usual one if there is none or it is not known. */
export function parseListOrder(text: string | null): ListOrder {
  return LIST_ORDERS.find((order) => order === text) ?? "usual";
}

/** What the orders by color and by name look at of an item. */
export interface Labeled {
  readonly name: string;
  readonly color: TrackedColor | null;
}

// Spanish rules: neither case nor accents count, and ñ goes after n. The numbers in a name go by
// their value, so "Leer 2" goes before "Leer 10".
const names = new Intl.Collator("es", { sensitivity: "base", numeric: true });

/** Compares two names as the alphabetical order does (RF-65). */
export const compareNames = (a: string, b: string): number =>
  names.compare(a, b);

// The colors go in the order of the palette, and the items without one at the end.
const colorRank = (color: TrackedColor | null) =>
  color === null ? TRACKED_COLORS.length : TRACKED_COLORS.indexOf(color);

const COMPARE: Record<ListOrder, (a: Labeled, b: Labeled) => number> = {
  usual: () => 0,
  color: (a, b) => colorRank(a.color) - colorRank(b.color),
  name: (a, b) => compareNames(a.name, b.name),
};

/**
 * Sorts `items`, which come in the usual order of their page, in `order` (RF-65). Ties keep the
 * usual order, so the usual order leaves them as they are.
 */
export function sortInListOrder<T>(
  items: readonly T[],
  labelOf: (item: T) => Labeled,
  order: ListOrder,
): T[] {
  const compare = COMPARE[order];
  // Array.prototype.sort is stable, so ties keep the usual order.
  return [...items].sort((a, b) => compare(labelOf(a), labelOf(b)));
}
