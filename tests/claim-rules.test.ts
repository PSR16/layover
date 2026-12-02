import { describe, it, expect } from 'vitest';
import { applyClaim, applyRelease, windowsOverlap } from '../src/lib/claim-rules.ts';

const makeSlot = (id, start, end, needed = 2) => ({
  id,
  routeId: id,
  nightOf: '2026-10-20',
  startsAt: `2026-10-21T${start}:00.000Z`,
  endsAt: `2026-10-21T${end}:00.000Z`,
  needed,
  kind: 'regular',
  source: 'sample',
});
const early = makeSlot('early', '10:00', '11:00');
const late = makeSlot('late', '11:00', '12:00');
const middle = makeSlot('middle', '10:30', '11:30');
const lookup = (...slots) => new Map(slots.map((slot) => [slot.id, slot]));
const ann = { id: 'ann', displayName: 'Ann', trained: false };
const claimOf = (personId, slotId) => ({ slotId, personId, claimedAt: '2026-10-20T12:00:00.000Z' });
const now = new Date('2026-10-21T08:00:00Z');

describe('a cancelled hold (spec 4 R9)', () => {
  it('does not block a slot that overlaps it', () => {
    const cancelled = { ...early, cancelledAt: '2026-10-21T01:00:00.000Z' };
    const outcome = applyClaim([claimOf('ann', 'early')], middle, ann, {
      now,
      slotsById: lookup(cancelled, middle),
    });
    expect(outcome.result.status).toBe('claimed');
  });
});
describe('applyClaim', () => {
  it('adds exactly one claim with the time of now', () => {
    const { claims, result } = applyClaim([], early, ann, { now, slotsById: lookup(early) });
    expect(claims).toEqual(
      [claimOf('ann', 'early')].map((item) => ({ ...item, claimedAt: now.toISOString() })),
    );
    expect(result).toEqual({ status: 'claimed', claim: claims[0] });
  });
  it('refuses a cancelled slot first and changes nothing', () => {
    const cancelled = { ...early, cancelledAt: '2026-10-21T07:00:00.000Z' };
    const held = [claimOf('x', 'early')];
    const after = new Date('2026-10-21T11:00:00Z');
    for (const moment of [now, after]) {
      const { claims, result } = applyClaim(held, cancelled, ann, {
        now: moment,
        slotsById: lookup(cancelled),
      });
      expect(result).toEqual({ status: 'cancelled' });
      expect(claims).toEqual(held);
    }
  });
  it('refuses an ended slot and changes nothing', () => {
    const after = new Date('2026-10-21T11:00:00Z');
    const { claims, result } = applyClaim([], early, ann, { now: after, slotsById: lookup(early) });
    expect(result).toEqual({ status: 'ended' });
    expect(claims).toEqual([]);
  });
  it('refuses a full slot', () => {
    const held = [claimOf('x', 'early'), claimOf('y', 'early')];
    const { claims, result } = applyClaim(held, early, ann, { now, slotsById: lookup(early) });
    expect(result).toEqual({ status: 'full' });
    expect(claims).toEqual(held);
  });
  it('counts sample claimants toward needed', () => {
    const held = [claimOf('sample-person-1', 'early')];
    const single = makeSlot('early', '10:00', '11:00', 1);
    expect(applyClaim(held, single, ann, { now, slotsById: lookup(single) }).result).toEqual({
      status: 'full',
    });
  });
  it('keeps one claim when claiming twice, even if the slot is now full', () => {
    const single = makeSlot('early', '10:00', '11:00', 1);
    const first = applyClaim([], single, ann, { now, slotsById: lookup(single) });
    const again = applyClaim(first.claims, single, ann, { now, slotsById: lookup(single) });
    expect(again.result.status).toBe('claimed');
    expect(again.claims).toHaveLength(1);
  });
  it('refuses an overlapping slot and names the held one', () => {
    const held = [claimOf('ann', 'early')];
    const { claims, result } = applyClaim(held, middle, ann, {
      now,
      slotsById: lookup(early, middle),
    });
    expect(result).toEqual({ status: 'overlap', heldSlotId: 'early' });
    expect(claims).toEqual(held);
  });
  it('allows back-to-back slots', () => {
    const held = [claimOf('ann', 'early')];
    expect(applyClaim(held, late, ann, { now, slotsById: lookup(early, late) }).result.status).toBe(
      'claimed',
    );
  });
  it('ignores another person overlapping hold', () => {
    const held = [claimOf('bob', 'early')];
    expect(
      applyClaim(held, middle, ann, { now, slotsById: lookup(early, middle) }).result.status,
    ).toBe('claimed');
  });
  it('ignores a held slot missing from the lookup', () => {
    const held = [claimOf('ann', 'gone')];
    expect(applyClaim(held, middle, ann, { now, slotsById: lookup(middle) }).result.status).toBe(
      'claimed',
    );
  });
  it('checks ended before already holds', () => {
    const held = [claimOf('ann', 'early')];
    const after = new Date('2026-10-21T11:00:00Z');
    expect(applyClaim(held, early, ann, { now: after, slotsById: lookup(early) }).result).toEqual({
      status: 'ended',
    });
  });
  it('checks overlap before full', () => {
    const full = makeSlot('middle', '10:30', '11:30', 1);
    const held = [claimOf('ann', 'early'), claimOf('bob', 'middle')];
    const { result } = applyClaim(held, full, ann, { now, slotsById: lookup(early, full) });
    expect(result.status).toBe('overlap');
  });
  it('does not change the input list', () => {
    const held = [claimOf('bob', 'early')];
    applyClaim(held, early, ann, { now, slotsById: lookup(early) });
    expect(held).toHaveLength(1);
  });
});

describe('applyRelease', () => {
  it('removes only that persons claim on that slot', () => {
    const held = [claimOf('ann', 'early'), claimOf('bob', 'early'), claimOf('ann', 'late')];
    const { claims, result } = applyRelease(held, 'early', 'ann');
    expect(result).toEqual({ status: 'released' });
    expect(claims).toEqual([claimOf('bob', 'early'), claimOf('ann', 'late')]);
  });
  it('changes nothing when the person does not hold the slot', () => {
    const held = [claimOf('bob', 'early')];
    expect(applyRelease(held, 'early', 'ann').claims).toEqual(held);
  });
});

describe('windowsOverlap', () => {
  it('is symmetric and half-open', () => {
    expect(windowsOverlap(early, middle)).toBe(true);
    expect(windowsOverlap(middle, early)).toBe(true);
    expect(windowsOverlap(early, late)).toBe(false);
  });
});
