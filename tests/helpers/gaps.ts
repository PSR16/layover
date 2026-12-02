import type { Claim, Route, Slot } from '../../src/lib/patrol-types.ts';
export const BASE = Date.parse('2026-10-21T09:00:00.000Z');
export const MINUTE = 60_000;
export const minuteAt = (minutes: number): string =>
  new Date(BASE + minutes * MINUTE).toISOString();
export const WINDOW = { startsAt: minuteAt(0), endsAt: minuteAt(120) };
export function makeRoute(id: string): Route {
  return { id, name: `Route ${id}`, placeIds: [], source: 'sample' };
}
export function gapSlot(id: string, routeId: string, range: [number, number], extra = {}): Slot {
  const [from, until] = range;
  return {
    id,
    routeId,
    nightOf: '2026-10-20',
    startsAt: minuteAt(from),
    endsAt: minuteAt(until),
    needed: 2,
    kind: 'regular',
    source: 'coordinator',
    ...extra,
  };
}
export function gapClaim(slotId: string, personId: string): Claim {
  return { slotId, personId, claimedAt: minuteAt(-10) };
}
/** A list reordered by a list of keys (the same list and keys always give the same order). */
export function shuffleBy<Item>(items: readonly Item[], keys: readonly number[]): Item[] {
  return items
    .map((item, index) => ({ item, key: keys[index % Math.max(keys.length, 1)] ?? 0, index }))
    .sort((first, second) => first.key - second.key || first.index - second.index)
    .map((entry) => entry.item);
}
