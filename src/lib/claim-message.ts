/**
 * Sentences for the result of a claim (spec 3 R11, R13, R14, R37). Pure: the caller passes the
 * slots and routes it already holds, and the time zone for clock text.
 */
import {
  CLAIM_CANCELLED,
  CLAIM_ENDED,
  CLAIM_FULL,
  CLAIM_NOT_SAVED,
  CLAIM_OVERLAP_UNKNOWN,
  CLAIM_UNKNOWN,
  overlapMessage,
} from './patrol-copy.ts';
import { formatWindow } from './slot-windows.ts';
import type { ClaimResult, Route, Slot } from './patrol-types.ts';
export interface SlotLookup {
  slots: readonly Slot[];
  routes: readonly Route[];
  timeZone: string;
}
export interface SlotDescription {
  routeName: string;
  windowText: string;
}
/** Route name and clock window of a slot, or null when the slot or its route is not listed. */
export function describeSlot(lookup: SlotLookup, slotId: string): SlotDescription | null {
  const slot = lookup.slots.find((entry) => entry.id === slotId);
  const route = lookup.routes.find((entry) => entry.id === slot?.routeId);
  if (!slot || !route) return null;
  return {
    routeName: route.name,
    windowText: formatWindow(slot.startsAt, slot.endsAt, lookup.timeZone),
  };
}
function overlapText(lookup: SlotLookup, heldSlotId: string): string {
  const held = describeSlot(lookup, heldSlotId);
  return held ? overlapMessage(held.routeName, held.windowText) : CLAIM_OVERLAP_UNKNOWN;
}
const REFUSALS: Partial<Record<ClaimResult['status'], string>> = {
  full: CLAIM_FULL,
  ended: CLAIM_ENDED,
  cancelled: CLAIM_CANCELLED,
  'unknown-slot': CLAIM_UNKNOWN,
  'storage-failed': CLAIM_NOT_SAVED,
};
/** The sentence for a claim that did not happen, or null when it succeeded. */
export function refusalText(result: ClaimResult, lookup: SlotLookup): string | null {
  if (result.status === 'overlap') return overlapText(lookup, result.heldSlotId);
  return REFUSALS[result.status] ?? null;
}
