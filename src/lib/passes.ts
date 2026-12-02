/**
 * Boarding passes (spec 3 R40, R41): one per slot the person holds, with what the pass shows
 * as plain text. Ordered by start time, then slot ID. Pure logic, no DOM or storage.
 */
import { PASS_START_LABEL } from './patrol-copy.ts';
import { UNNAMED_BUILDING } from './place-description.ts';
import { isSampleRoute, type RouteRow } from './route-rows.ts';
import { formatWindow } from './slot-windows.ts';
import type { Claim, Route, Slot } from './patrol-types.ts';
import type { RiskLevel } from './types.ts';
export interface Pass {
  slotId: string;
  routeName: string;
  /** "Thu, Nov 26": the date the night started. */
  nightText: string;
  windowText: string;
  /** "Start: <first place on the route>". */
  startText: string;
  level: RiskLevel | null;
  reasons: string[];
  surge: boolean;
  isSample: boolean;
  /** The coordinator cancelled the slot (spec 4 R9). The pass stays, with no Release. */
  cancelled: boolean;
}
export interface PassInput {
  routes: readonly Route[];
  slots: readonly Slot[];
  claims: readonly Claim[];
  personId: string;
  rows: readonly RouteRow[];
  names: Record<string, string>;
  timeZone: string;
}
/** The night-of date as written in the city: the date string has no time of day. */
export function formatNightOf(nightOf: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${nightOf}T00:00:00Z`));
}
function passFor(slot: Slot, route: Route, input: PassInput): Pass {
  const row = input.rows.find((entry) => entry.route.id === route.id);
  const firstPlace = route.placeIds[0];
  return {
    slotId: slot.id,
    routeName: route.name,
    nightText: formatNightOf(slot.nightOf),
    windowText: formatWindow(slot.startsAt, slot.endsAt, input.timeZone),
    startText: `${PASS_START_LABEL}: ${input.names[firstPlace] ?? UNNAMED_BUILDING}`,
    level: row?.level ?? null,
    reasons: row?.reasons ?? [],
    surge: slot.kind === 'surge',
    isSample: isSampleRoute(route) || slot.source !== 'map',
    cancelled: Boolean(slot.cancelledAt),
  };
}
function heldSlots(input: PassInput): { slot: Slot; route: Route }[] {
  const held = new Set(
    input.claims.filter((claim) => claim.personId === input.personId).map((claim) => claim.slotId),
  );
  const found: { slot: Slot; route: Route }[] = [];
  for (const slot of input.slots) {
    const route = input.routes.find((entry) => entry.id === slot.routeId);
    if (held.has(slot.id) && route) found.push({ slot, route });
  }
  return found;
}
function compareSlots(first: Slot, second: Slot): number {
  const byStart = Date.parse(first.startsAt) - Date.parse(second.startsAt);
  if (byStart !== 0) return byStart;
  if (first.id < second.id) return -1;
  return first.id > second.id ? 1 : 0;
}
export function buildPasses(input: PassInput): Pass[] {
  return heldSlots(input)
    .sort((first, second) => compareSlots(first.slot, second.slot))
    .map(({ slot, route }) => passFor(slot, route, input));
}
/**
 * Where a held slot sits in the person's pass list (0 first), counting the other held slots that
 * start earlier. The release flow uses it to show "Released. Undo" where the pass was (R16).
 */
export function passPosition(
  input: Omit<PassInput, 'rows' | 'names' | 'timeZone'>,
  slotId: string,
) {
  const held = heldSlots({ ...input, rows: [], names: {}, timeZone: '' }).map(
    (entry) => entry.slot,
  );
  const target = held.find((slot) => slot.id === slotId);
  if (!target) return held.length;
  return held.filter((slot) => compareSlots(slot, target) < 0).length;
}
