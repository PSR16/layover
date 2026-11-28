import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { mergeSlotLists } from '../src/lib/slot-merge.ts';

const slot = (id, needed = 2) => ({
  id,
  routeId: 'lakefront-south',
  nightOf: '2026-10-20',
  startsAt: '2026-10-21T10:45:00.000Z',
  endsAt: '2026-10-21T12:15:00.000Z',
  needed,
  kind: 'regular',
  source: 'sample',
});

const idOf = (entry) => entry.id;
const toSlot = (entry) => slot(entry.id, entry.needed);
const toSlots = (list) => list.map(toSlot);
const isFirstOccurrence = (flat) => (entry) => entry === firstWithId(flat, entry.id);
const firstWithId = (list, id) => list.find((candidate) => candidate.id === id);

describe('mergeSlotLists (spec 3 R4)', () => {
  it('keeps the slot from the earlier list on a duplicate ID', () => {
    const merged = mergeSlotLists([[slot('a', 1)], [slot('a', 5), slot('b')]]);
    expect(merged.map((entry) => [entry.id, entry.needed])).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
  });
  it('handles no lists and empty lists', () => {
    expect(mergeSlotLists([])).toEqual([]);
    expect(mergeSlotLists([[], []])).toEqual([]);
  });
  it('keeps a duplicate inside one list once', () => {
    expect(mergeSlotLists([[slot('a', 1), slot('a', 2)]])).toHaveLength(1);
  });
  it('property: unique IDs, none lost, earliest list wins', () => {
    // Feature: slots-and-volunteer-journey, merge. Validates: Requirements 4
    const entryArbitrary = fastCheck.record({
      id: fastCheck.constantFrom('a', 'b', 'c', 'd', 'e'),
      needed: fastCheck.integer({ min: 1, max: 9 }),
    });
    const listsArbitrary = fastCheck.array(fastCheck.array(entryArbitrary, { maxLength: 6 }), {
      maxLength: 4,
    });
    fastCheck.assert(
      fastCheck.property(listsArbitrary, (lists) => {
        const slotLists = lists.map(toSlots);
        const merged = mergeSlotLists(slotLists);
        const flat = slotLists.flat();
        const mergedIds = merged.map(idOf);
        expect(new Set(mergedIds).size).toBe(merged.length);
        expect(new Set(mergedIds)).toEqual(new Set(flat.map(idOf)));
        expect(merged.every(isFirstOccurrence(flat))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});
