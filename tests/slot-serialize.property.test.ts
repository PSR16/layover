import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { parseSlots, serializeSlots } from '../src/lib/slot-serialize.ts';
import type { Slot } from '../src/lib/patrol-types.ts';

const idArbitrary = fastCheck.string({ minLength: 1, maxLength: 30 });
const instantArbitrary = fastCheck
  .integer({ min: Date.parse('2020-01-01'), max: Date.parse('2040-01-01') })
  .map((time) => new Date(time).toISOString());
const slotArbitrary: fastCheck.Arbitrary<Slot> = fastCheck
  .record({
    id: idArbitrary,
    routeId: idArbitrary,
    nightOf: fastCheck.constant('2026-10-20'),
    startsAt: instantArbitrary,
    length: fastCheck.integer({ min: 1, max: 5 * 3_600_000 }),
    needed: fastCheck.integer({ min: 1, max: 20 }),
    kind: fastCheck.constantFrom('regular' as const, 'surge' as const),
    cancelledAt: fastCheck.option(instantArbitrary, { nil: undefined }),
    updatedAt: fastCheck.option(instantArbitrary, { nil: undefined }),
    createdBy: fastCheck.option(idArbitrary, { nil: undefined }),
  })
  .map(({ length, startsAt, cancelledAt, updatedAt, createdBy, ...rest }) => ({
    ...rest,
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + length).toISOString(),
    source: 'coordinator' as const,
    ...(cancelledAt === undefined ? {} : { cancelledAt }),
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(createdBy === undefined ? {} : { createdBy }),
  }));
const slotsArbitrary = fastCheck.uniqueArray(slotArbitrary, {
  maxLength: 20,
  selector: (slot) => slot.id,
});

function checkNeverThrows(text: string, value: unknown): void {
  for (const input of [text, JSON.stringify(value), value]) {
    expect(parseSlots(input)).toHaveProperty('damaged');
  }
}

function checkValidKept(slots: Slot[], junk: unknown): void {
  const raw = JSON.stringify({ version: 1, slots: [junk, ...slots, junk] });
  const ownIds = new Set(slots.map((slot) => slot.id));
  expect(parseSlots(raw).slots.filter((slot) => ownIds.has(slot.id))).toEqual(slots);
}

// Feature: 04-coordinator-tools, Property 9: saved slots round trip.
// **Validates: Requirements 5, 6**
describe('Property 9: saved slots', () => {
  it('serialize then parse returns the same slots and no damage', () => {
    fastCheck.assert(
      fastCheck.property(slotsArbitrary, (slots) => {
        expect(parseSlots(serializeSlots(slots))).toEqual({ slots, damaged: false });
      }),
      { numRuns: 200 },
    );
  });

  it('never throws on any text', () => {
    const run = (): void =>
      fastCheck.assert(
        fastCheck.property(
          fastCheck.string({ maxLength: 200 }),
          fastCheck.jsonValue(),
          checkNeverThrows,
        ),
        { numRuns: 300 },
      );
    expect(run).not.toThrow();
  });

  it('dropping an invalid entry leaves the valid ones unchanged', () => {
    const run = (): void =>
      fastCheck.assert(fastCheck.property(slotsArbitrary, fastCheck.jsonValue(), checkValidKept), {
        numRuns: 200,
      });
    expect(run).not.toThrow();
  });
});
