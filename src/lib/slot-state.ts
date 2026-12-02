/**
 * Slot state (spec 3 R7, spec 4 R9: a cancelled slot is never open): derived only from the slot, its claims and the clock, so the order
 * of the claim list never matters. Pure, no DOM, network or storage.
 */
import type { Claim, Slot, SlotState } from './patrol-types.ts';

export function countClaims(claims: readonly Claim[], slotId: string): number {
  return claims.filter((claim) => claim.slotId === slotId).length;
}

export function hasEnded(slot: Slot, now: Date): boolean {
  return now.getTime() >= Date.parse(slot.endsAt);
}

export function slotState(slot: Slot, claims: readonly Claim[], now: Date): SlotState {
  if (slot.cancelledAt) return 'cancelled';
  if (hasEnded(slot, now)) return 'ended';
  if (countClaims(claims, slot.id) >= slot.needed) return 'full';
  return 'open';
}
