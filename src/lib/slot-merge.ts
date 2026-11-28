/**
 * Merges slot lists from several sources (spec 3 R4). Lists come in source priority order. When
 * two slots share an ID the one from the earlier list is kept. Order is first seen. Pure logic.
 */
import type { Slot } from './patrol-types.ts';

export function mergeSlotLists(lists: Slot[][]): Slot[] {
  const byId = new Map<string, Slot>();
  for (const slot of lists.flat()) {
    if (!byId.has(slot.id)) {
      byId.set(slot.id, slot);
    }
  }
  return [...byId.values()];
}
