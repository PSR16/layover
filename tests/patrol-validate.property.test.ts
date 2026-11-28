import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { keepValidRoutes, keepValidSlots, validateSlot } from '../src/lib/patrol-validate.ts';

const known = new Set(['r1', 'r2']);
const validSlot = fastCheck
  .record({
    index: fastCheck.nat(1000),
    routeId: fastCheck.constantFrom('r1', 'r2'),
    start: fastCheck.integer({ min: 1_700_000_000_000, max: 1_900_000_000_000 }),
    length: fastCheck.integer({ min: 1, max: 10_000_000 }),
    needed: fastCheck.integer({ min: 1, max: 20 }),
    kind: fastCheck.constantFrom('regular', 'surge'),
  })
  .map(({ index, routeId, start, length, needed, kind }) => ({
    id: `${routeId}:${index}`,
    routeId,
    nightOf: '2026-10-16',
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + length).toISOString(),
    needed,
    kind,
    source: 'sample',
  }));
const brokenSlot = fastCheck.oneof(
  validSlot.map((slot) => ({ ...slot, needed: 0 })),
  validSlot.map((slot) => ({ ...slot, routeId: 'unknown' })),
  validSlot.map((slot) => ({ ...slot, endsAt: slot.startsAt })),
  fastCheck.anything(),
);

const isInvalid = (input: unknown): boolean => validateSlot(input, known).length > 0;
const isValid = (input: unknown): boolean => !isInvalid(input);

function expectKeptAreTheValidOnes(inputs: unknown[]): void {
  const expected = inputs.filter(isValid);
  const result = keepValidSlots(inputs, known);
  expect(result.slots).toEqual(expected);
  expect(result.dropped).toBe(inputs.length - expected.length);
}

function expectInterleavingChangesNothing(goodOnes: unknown[], badOnes: unknown[]): void {
  const invalidOnly = badOnes.filter(isInvalid);
  const interleaved = goodOnes.flatMap((slot, index) => [slot, invalidOnly[index]]);
  const kept = keepValidSlots(
    interleaved.filter((input) => input !== undefined),
    known,
  );
  expect(kept.slots).toEqual(goodOnes);
}

function expectNeverThrows(inputs: unknown[]): void {
  expect(() => keepValidSlots(inputs, known)).not.toThrow();
  expect(() => keepValidRoutes(inputs)).not.toThrow();
}

describe('Feature: slots-and-volunteer-journey, Property 10: invalid records are dropped alone', () => {
  /** **Validates: Requirements 2** */
  it('removing the invalid slots leaves the valid ones unchanged and in order', () => {
    const mixed = fastCheck.array(fastCheck.oneof(validSlot, brokenSlot), { maxLength: 30 });
    expect(() =>
      fastCheck.assert(fastCheck.property(mixed, expectKeptAreTheValidOnes), { numRuns: 200 }),
    ).not.toThrow();
  });

  it('invalid slots placed between valid ones never change the valid result', () => {
    const valid = fastCheck.array(validSlot, { maxLength: 10 });
    const broken = fastCheck.array(brokenSlot, { maxLength: 10 });
    expect(() =>
      fastCheck.assert(fastCheck.property(valid, broken, expectInterleavingChangesNothing)),
    ).not.toThrow();
  });

  it('never throws on any input', () => {
    expect(() =>
      fastCheck.assert(
        fastCheck.property(fastCheck.array(fastCheck.anything()), expectNeverThrows),
      ),
    ).not.toThrow();
  });
});
