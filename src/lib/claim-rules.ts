/**
 * Claim and release rules (spec 3 R10 to R15, R17). `applyClaim` is the only way a claim is
 * added, so capacity (R10) holds for every store. Check order: cancelled, ended, already holds, overlap,
 * full. Sample claimants are ordinary claims in the list and count toward `needed`.
 * Pure, no DOM, network or storage.
 */
import type { Claim, ClaimResult, Person, Slot } from './patrol-types.ts';
import { countClaims, hasEnded } from './slot-state.ts';

export interface ClaimOutcome {
  claims: Claim[];
  result: ClaimResult;
}

/** Half-open windows [startsAt, endsAt): back-to-back slots do not overlap. */
export function windowsOverlap(first: Slot, second: Slot): boolean {
  return (
    Date.parse(first.startsAt) < Date.parse(second.endsAt) &&
    Date.parse(second.startsAt) < Date.parse(first.endsAt)
  );
}

/**
 * The held slot that overlaps `slot`, if any. Held slots missing from the lookup are ignored, and
 * so is a cancelled one: no patrol runs, so it must not stop the person taking another slot.
 */
export function findOverlappingHold(
  claims: readonly Claim[],
  slot: Slot,
  personId: string,
  slotsById: ReadonlyMap<string, Slot>,
): Slot | undefined {
  for (const claim of claims) {
    if (claim.personId !== personId) continue;
    const held = slotsById.get(claim.slotId);
    if (held && !held.cancelledAt && windowsOverlap(held, slot)) return held;
  }
  return undefined;
}

function unchanged(claims: readonly Claim[], result: ClaimResult): ClaimOutcome {
  return { claims: [...claims], result };
}

/** The clock and the lookup of held slots' windows (needed for the overlap check). */
export interface ClaimContext {
  now: Date;
  slotsById: ReadonlyMap<string, Slot>;
}

export function applyClaim(
  claims: readonly Claim[],
  slot: Slot,
  person: Person,
  context: ClaimContext,
): ClaimOutcome {
  const { now, slotsById } = context;
  if (slot.cancelledAt) return unchanged(claims, { status: 'cancelled' });
  if (hasEnded(slot, now)) return unchanged(claims, { status: 'ended' });
  const existing = claims.find((held) => held.slotId === slot.id && held.personId === person.id);
  if (existing) return unchanged(claims, { status: 'claimed', claim: existing });
  const overlapping = findOverlappingHold(claims, slot, person.id, slotsById);
  if (overlapping) return unchanged(claims, { status: 'overlap', heldSlotId: overlapping.id });
  if (countClaims(claims, slot.id) >= slot.needed) return unchanged(claims, { status: 'full' });
  const claim: Claim = { slotId: slot.id, personId: person.id, claimedAt: now.toISOString() };
  return { claims: [...claims, claim], result: { status: 'claimed', claim } };
}

/** Removes only that person's claim on that slot. No match changes nothing (R15). */
export function applyRelease(
  claims: readonly Claim[],
  slotId: string,
  personId: string,
): ClaimOutcome {
  const kept = claims.filter((claim) => !(claim.slotId === slotId && claim.personId === personId));
  return { claims: kept, result: { status: 'released' } };
}
