import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { applyClaim, applyRelease, windowsOverlap } from '../src/lib/claim-rules.ts';
import { slotState } from '../src/lib/slot-state.ts';

// Feature: slots-and-volunteer-journey. Up to four slots with random, often overlapping windows.
const HOUR = 3_600_000;
const BASE = Date.parse('2026-10-21T10:00:00Z');
const NOW = new Date(BASE - 5 * HOUR);
const people = ['p0', 'p1', 'p2', 'p3'].map((id) => ({ id, displayName: id, trained: false }));

const makeSlot = ([startHour, hours, needed], index) => ({
  id: `s${index}`,
  routeId: `s${index}`,
  nightOf: '2026-10-20',
  startsAt: new Date(BASE + startHour * HOUR).toISOString(),
  endsAt: new Date(BASE + (startHour + hours) * HOUR).toISOString(),
  needed,
  kind: 'regular',
  source: 'sample',
});
const slotRow = fastCheck.tuple(
  fastCheck.integer({ min: 0, max: 6 }),
  fastCheck.integer({ min: 1, max: 3 }),
  fastCheck.integer({ min: 1, max: 3 }),
);
const slotsArbitrary = fastCheck
  .array(slotRow, { minLength: 1, maxLength: 4 })
  .map((rows) => rows.map(makeSlot));
const operationArbitrary = fastCheck.record({
  kind: fastCheck.constantFrom('claim', 'release'),
  slotIndex: fastCheck.nat(10),
  personIndex: fastCheck.nat(3),
});
const scenario = fastCheck.tuple(
  slotsArbitrary,
  fastCheck.array(operationArbitrary, { maxLength: 40 }),
);
const pick = fastCheck.record({ slotIndex: fastCheck.nat(10), personIndex: fastCheck.nat(3) });

const contextFor = (slots, now = NOW) => ({
  now,
  slotsById: new Map(slots.map((slot) => [slot.id, slot])),
});

function runOperations(slots, operations) {
  const context = contextFor(slots);
  const snapshots = [];
  let claims = [];
  for (const operation of operations) {
    const slot = slots[operation.slotIndex % slots.length];
    const person = people[operation.personIndex];
    claims =
      operation.kind === 'claim'
        ? applyClaim(claims, slot, person, context).claims
        : applyRelease(claims, slot.id, person.id).claims;
    snapshots.push(claims);
  }
  return { claims: snapshots.at(-1) ?? [], snapshots };
}

const holds = (claims, slot, person) =>
  claims.some((claim) => claim.slotId === slot.id && claim.personId === person.id);
const heldSlotIds = (claims, person) =>
  claims
    .filter((claim) => claim.personId === person.id)
    .map((claim) => claim.slotId)
    .sort();
const countOn = (claims, slot) => claims.filter((claim) => claim.slotId === slot.id).length;

function assertCapacity([slots, operations]) {
  const { snapshots } = runOperations(slots, operations);
  for (const claims of snapshots) {
    for (const slot of slots) expect(countOn(claims, slot)).toBeLessThanOrEqual(slot.needed);
  }
}

function assertNoOverlap([slots, operations]) {
  const { claims } = runOperations(slots, operations);
  const byId = contextFor(slots).slotsById;
  for (const person of people) {
    const held = heldSlotIds(claims, person).map((id) => byId.get(id));
    for (const [index, first] of held.entries()) {
      for (const second of held.slice(index + 1)) {
        expect(windowsOverlap(first, second)).toBe(false);
      }
    }
  }
}

function assertIdempotent([slots, operations], target) {
  const { claims } = runOperations(slots, operations);
  const slot = slots[target.slotIndex % slots.length];
  const person = people[target.personIndex];
  const context = contextFor(slots);
  const once = applyClaim(claims, slot, person, context);
  expect(applyClaim(once.claims, slot, person, context).claims).toEqual(once.claims);
}

function assertClaimThenRelease([slots, operations], target) {
  const { claims } = runOperations(slots, operations);
  const slot = slots[target.slotIndex % slots.length];
  const person = people[target.personIndex];
  const claimed = applyClaim(claims, slot, person, contextFor(slots));
  if (holds(claims, slot, person) || claimed.result.status !== 'claimed') return;
  expect(applyRelease(claimed.claims, slot.id, person.id).claims).toEqual(claims);
}

function assertReleaseThenUndo([slots, operations], target) {
  const { claims } = runOperations(slots, operations);
  const slot = slots[target.slotIndex % slots.length];
  const person = people[target.personIndex];
  if (!holds(claims, slot, person)) return;
  const released = applyRelease(claims, slot.id, person.id);
  const undone = applyClaim(released.claims, slot, person, contextFor(slots));
  expect(undone.result.status).toBe('claimed');
  expect(heldSlotIds(undone.claims, person)).toEqual(heldSlotIds(claims, person));
  expect(undone.claims).toHaveLength(claims.length);
}

function assertStateRules([slots, operations], hourOffset, target) {
  const { claims } = runOperations(slots, operations);
  const slot = slots[target.slotIndex % slots.length];
  const person = people[target.personIndex];
  const checkedAt = new Date(BASE + hourOffset * HOUR);
  const state = slotState(slot, claims, checkedAt);
  expect(slotState(slot, [...claims].reverse(), checkedAt)).toBe(state);
  const status = applyClaim(claims, slot, person, contextFor(slots, checkedAt)).result.status;
  if (state === 'ended') expect(status).toBe('ended');
  if (state === 'full' && !holds(claims, slot, person)) expect(status).not.toBe('claimed');
}

const options = { numRuns: 200 };

describe('claim rules properties', () => {
  it('Property 1: capacity is never exceeded', () => {
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, assertCapacity), options),
    ).not.toThrow();
  });
  it('Property 2: claiming twice equals claiming once', () => {
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, pick, assertIdempotent), options),
    ).not.toThrow();
  });
  it('Property 3: claim then release restores the claims', () => {
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, pick, assertClaimThenRelease), options),
    ).not.toThrow();
  });
  it('Property 3b: release then undo restores the claims while room remains', () => {
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, pick, assertReleaseThenUndo), options),
    ).not.toThrow();
  });
  it('Property 4: nobody holds two overlapping slots', () => {
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, assertNoOverlap), options),
    ).not.toThrow();
  });
  it('Property 5: state ignores claim order; ended and full slots are not claimable', () => {
    const hours = fastCheck.integer({ min: -2, max: 12 });
    expect(() =>
      fastCheck.assert(fastCheck.property(scenario, hours, pick, assertStateRules), options),
    ).not.toThrow();
  });
});
