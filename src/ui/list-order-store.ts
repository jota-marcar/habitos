// Remembers on the device the order of the list of each page (RF-65). It is a preference of how
// the list looks, not data of the account, so it does not synchronize. It lives outside the
// database on purpose: a migration would stop the app from starting if an over-the-air update
// that added it were rolled back.

import Storage from "expo-sqlite/kv-store";

import { parseListOrder, type ListOrder } from "@/domain/list-order";
import type { Horizon } from "@/shared/horizon-request";

const keyOf = (horizon: Horizon) => `listOrder.${horizon}`;

/**
 * The order of the list of `horizon`. It is read at once, so that the list is never shown in
 * another order first; if it cannot be read, the list goes in its usual order.
 */
export function readListOrder(horizon: Horizon): ListOrder {
  try {
    return parseListOrder(Storage.getItemSync(keyOf(horizon)));
  } catch (error) {
    console.warn("The order of the list could not be read.", error);
    return "usual";
  }
}

/** Remembers the order of the list of `horizon`. It never fails: the order is not worth an error. */
export async function saveListOrder(
  horizon: Horizon,
  order: ListOrder,
): Promise<void> {
  try {
    await Storage.setItem(keyOf(horizon), order);
  } catch (error) {
    console.warn("The order of the list could not be saved.", error);
  }
}
