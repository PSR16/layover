import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { DEMO_PEOPLE, planDemoClaims, planDemoClear } from '../src/lib/demo-seed.ts';
import type { Claim, Slot } from '../src/lib/patrol-types.ts';
import { applyClaim } from '../src/lib/claim-rules.ts';
import { gapClaim, gapSlot, minuteAt } from './helpers/gaps.ts';

const NOW = new Date(minuteAt(0));
const slotPartsArb = fastCheck.record({
  from: fastCheck.integer({ min: -60, max: 120 }),
  length: fastCheck.integer({ min: 15, max: 120 }),
  needed: fastCheck.integer({ min: 1, max: 4 }),
  cancelled: fastCheck.boolean(),
});
const holdArb = fastCheck.record({
  slot: fastCheck.nat(8),
  person: fastCheck.constantFrom('p1', 'p2', 'sample-person-1'),
});
const scenarioArb = fastCheck.record({
  parts: fastCheck.array(slotPartsArb, { maxLength: 8 }),
  holds: fastCheck.array(holdArb, { maxLength: 6 }),
});
interface Parts {
  from: number;
  length: number;
  needed: number;
  cancelled: boolean;
}

function toSlot(parts: Parts, index: number): Slot {
  const cancelled = parts.cancelled ? { cancelledAt: minuteAt(-90) } : {};
  const range: [number, number] = [parts.from, parts.from + parts.length];
  return gapSlot(`s${index}`, `r${index}`, range, { needed: parts.needed, ...cancelled });
}

function replayOne(current: Claim[], claim: Claim, lookup: Map<string, Slot>): Claim[] | null {
  const slot = lookup.get(claim.slotId);
  const person = DEMO_PEOPLE.find((entry) => entry.id === claim.personId);
  if (!slot || !person) return null;
  const outcome = applyClaim(current, slot, person, { now: NOW, slotsById: lookup });
  return outcome.result.status === 'claimed' ? outcome.claims : null;
}

function replayPlan(plan: Claim[], claims: Claim[], slots: Slot[]): boolean {
  const lookup = new Map(slots.map((slot) => [slot.id, slot]));
  let current: Claim[] | null = claims;
  for (const claim of plan) {
    current = current && replayOne(current, claim, lookup);
  }
  return current !== null;
}

function holdsOn(slots: Slot[], holds: { slot: number; person: string }[]): Claim[] {
  if (slots.length === 0) return [];
  return holds.map((hold) => gapClaim(slots[hold.slot % slots.length].id, hold.person));
}

function withoutDemo(claims: Claim[]): Claim[] {
  const removed = planDemoClear(claims);
  return claims.filter((claim) => !removed.includes(claim));
}

// Feature: 04-coordinator-tools, Property 10: Demo claims are idempotent and reversible
describe('demo claims', () => {
  it('load once or twice alike, obey the claim rules, and clear only demo claims', () => {
    // **Validates: Requirements 25**
    fastCheck.assert(
      fastCheck.property(scenarioArb, (scenario) => {
        const slots = scenario.parts.map(toSlot);
        const claims = holdsOn(slots, scenario.holds);
        const plan = planDemoClaims({ slots, claims, now: NOW });
        const loaded = [...claims, ...plan];
        expect(replayPlan(plan, claims, slots)).toBe(true);
        expect(planDemoClaims({ slots, claims: loaded, now: NOW })).toEqual([]);
        expect(withoutDemo(loaded)).toEqual(withoutDemo(claims));
      }),
      { numRuns: 200 },
    );
  });
});
