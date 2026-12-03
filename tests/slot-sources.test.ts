import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import {
  SLOT_SOURCES,
  createSampleSlotSource,
  loadSlots,
  sampleSlotSource,
} from '../src/api/slot-sources.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { effectiveSource } from '../src/lib/data-source.ts';
import { validateSlot } from '../src/lib/patrol-validate.ts';
import { slotWindow } from '../src/lib/slot-windows.ts';
import { snapWindow } from '../src/lib/surge-plan.ts';
import { CHICAGO } from '../src/config/city.ts';

// 10:00 in Chicago on 2026-10-20, so tonight is the night of 2026-10-20.
const NOW = new Date('2026-10-20T15:00:00Z');
const source = createSampleSlotSource(() => NOW);
const routeIds = new Set(SAMPLE_ROUTES.map((route) => route.id));
const daysAfter = (isoDate, days) =>
  new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const fakeSource = (id, slots) => ({ id, load: async () => ({ slots, savedOn: '2026-10-20' }) });
const brokenSource = (id, error) => ({
  id,
  load: async () => {
    throw error;
  },
});
const plainSlot = (overrides = {}) => ({
  id: 'lakefront-south:2026-10-20',
  routeId: 'lakefront-south',
  nightOf: '2026-10-20',
  startsAt: '2026-10-21T10:45:00.000Z',
  endsAt: '2026-10-21T12:15:00.000Z',
  needed: 2,
  kind: 'regular',
  source: 'sample',
  ...overrides,
});

describe('sample slot source (spec 3 R5, R8, R42)', () => {
  it('offers tonight and the next two nights, one slot per route', async () => {
    for (const offset of [0, 1, 2]) {
      const { slots } = await source.load(daysAfter('2026-10-20', offset));
      const regular = slots.filter((slot) => slot.kind === 'regular');
      expect(regular.map((slot) => slot.routeId).sort()).toEqual([...routeIds].sort());
    }
  });
  it('offers nothing for yesterday, three nights ahead or a replay night', async () => {
    for (const night of ['2026-10-19', '2026-10-23', '2023-10-04', '2012-04-18']) {
      expect((await source.load(night)).slots).toEqual([]);
    }
  });
  it('puts the window around sunrise, in whole minutes so a suggestion matches it', async () => {
    const { slots } = await source.load('2026-10-20');
    const expected = snapWindow(
      slotWindow('2026-10-20', CHICAGO.center, { minutesBefore: 90, minutesAfter: 30 }),
    );
    for (const slot of slots) {
      expect(slot.startsAt).toBe(expected.startsAt);
      expect(slot.endsAt).toBe(expected.endsAt);
      expect(Date.parse(slot.endsAt)).toBeGreaterThan(Date.parse(slot.startsAt));
    }
  });
  it('has a partly filled slot, a full slot and a surge slot tonight (R8)', async () => {
    const { slots } = await source.load('2026-10-20');
    const claims = sampleClaimsFor('2026-10-20');
    const held = (slot) => claims.filter((claim) => claim.slotId === slot.id).length;
    expect(slots.some((slot) => held(slot) > 0 && held(slot) < slot.needed)).toBe(true);
    expect(slots.some((slot) => held(slot) === slot.needed)).toBe(true);
    expect(slots.filter((slot) => slot.kind === 'surge')).toHaveLength(1);
    for (const claim of claims) {
      expect(slots.some((slot) => slot.id === claim.slotId)).toBe(true);
    }
  });
  it('has no surge slot and no sample claimant target on the later nights', async () => {
    const { slots } = await source.load('2026-10-21');
    expect(slots.some((slot) => slot.kind === 'surge')).toBe(false);
    const claimed = sampleClaimsFor('2026-10-20').map((claim) => claim.slotId);
    expect(slots.some((slot) => claimed.includes(slot.id))).toBe(false);
  });
  it('counts the night after midnight as the same tonight', async () => {
    const afterMidnight = createSampleSlotSource(() => new Date('2026-10-21T06:00:00Z'));
    expect((await afterMidnight.load('2026-10-20')).slots.length).toBeGreaterThan(0);
    expect((await afterMidnight.load('2026-10-23')).slots).toEqual([]);
  });
  it('gives unique IDs and valid, sample-labelled slots', async () => {
    const { slots, savedOn } = await source.load('2026-10-20');
    expect(new Set(slots.map((slot) => slot.id)).size).toBe(slots.length);
    expect(savedOn).toBe('2026-10-20');
    for (const slot of slots) {
      expect(validateSlot(slot, routeIds)).toEqual([]);
      expect(effectiveSource(slot)).toBe('sample');
      expect(slot.source).toBe('sample');
    }
  });
  it('is the only default source, with the real clock', () => {
    expect(SLOT_SOURCES).toEqual([sampleSlotSource]);
    expect(sampleSlotSource.id).toBe('sample');
  });
  it('property: slots exist exactly for the three offered nights, all valid and sample', async () => {
    // Feature: slots-and-volunteer-journey, sample source. Validates: Requirements 5, 42
    await fastCheck.assert(
      fastCheck.asyncProperty(
        fastCheck.date({
          min: new Date('2024-01-01'),
          max: new Date('2030-12-31'),
          noInvalidDate: true,
        }),
        fastCheck.integer({ min: -4, max: 6 }),
        async (now, offset) => {
          const clocked = createSampleSlotSource(() => now);
          const tonightSlots = [];
          for (let probe = -1; probe <= 1; probe += 1) {
            const day = daysAfter(now.toISOString().slice(0, 10), probe);
            if ((await clocked.load(day)).slots.length > 0) {
              tonightSlots.push(day);
            }
          }
          const start = tonightSlots.length ? tonightSlots[0] : null;
          expect(start).not.toBeNull();
          const night = daysAfter(start, offset);
          const { slots } = await clocked.load(night);
          expect(slots.length > 0).toBe(offset >= 0 && offset <= 2);
          for (const slot of slots) {
            expect(validateSlot(slot, routeIds)).toEqual([]);
            expect(slot.source).toBe('sample');
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe('loadSlots (spec 3 R2, R3, R4)', () => {
  it('loads the sample routes and slots', async () => {
    const result = await loadSlots('2026-10-20', [source]);
    expect(result.loaded).toEqual([{ id: 'sample', savedOn: '2026-10-20' }]);
    expect(result.failed).toEqual([]);
    expect(result.routes).toHaveLength(SAMPLE_ROUTES.length);
    expect(result.slots).toHaveLength(4);
    expect(result.dropped).toBe(0);
  });
  it('keeps the earlier source on a duplicate ID', async () => {
    const result = await loadSlots('2026-10-20', [
      fakeSource('first', [plainSlot({ needed: 1 })]),
      fakeSource('second', [plainSlot({ needed: 9 }), plainSlot({ id: 'other', needed: 3 })]),
    ]);
    expect(result.slots.map((slot) => [slot.id, slot.needed])).toEqual([
      ['lakefront-south:2026-10-20', 1],
      ['other', 3],
    ]);
  });
  it('lets one failing source fail alone, in either order', async () => {
    const good = fakeSource('good', [plainSlot()]);
    const bad = brokenSource('bad', new Error('offline'));
    for (const sources of [
      [bad, good],
      [good, bad],
    ]) {
      const result = await loadSlots('2026-10-20', sources);
      expect(result.slots).toHaveLength(1);
      expect(result.loaded.map((entry) => entry.id)).toEqual(['good']);
      expect(result.failed).toEqual([{ id: 'bad', reason: 'offline' }]);
    }
  });
  it('reports a generic reason for a rejection that is not an Error', async () => {
    const result = await loadSlots('2026-10-20', [brokenSource('bad', 'nope')]);
    expect(result.failed).toEqual([{ id: 'bad', reason: 'Could not load' }]);
    expect(result.slots).toEqual([]);
  });
  it('drops invalid slots and counts them', async () => {
    const result = await loadSlots('2026-10-20', [
      fakeSource('mixed', [
        plainSlot(),
        plainSlot({ id: 'no-route', routeId: 'unknown-route' }),
        plainSlot({ id: 'zero', needed: 0 }),
        plainSlot({ id: 'backwards', endsAt: '2026-10-21T10:00:00.000Z' }),
      ]),
    ]);
    expect(result.slots.map((slot) => slot.id)).toEqual(['lakefront-south:2026-10-20']);
    expect(result.dropped).toBe(3);
  });
  it('drops an invalid route and the slots that point at it', async () => {
    const result = await loadSlots(
      '2026-10-20',
      [fakeSource('one', [plainSlot()])],
      [{ id: 'lakefront-south', name: '', placeIds: [], source: 'sample' }],
    );
    expect(result.routes).toEqual([]);
    expect(result.slots).toEqual([]);
    expect(result.dropped).toBe(2);
  });
  it('gives no slots for a replay night with the default sources', async () => {
    const result = await loadSlots('2023-10-04');
    expect(result.slots).toEqual([]);
    expect(result.failed).toEqual([]);
  });
});
