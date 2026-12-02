import { describe, it, expect } from 'vitest';
import {
  SLOT_END_BEFORE_START,
  SLOT_END_INVALID,
  SLOT_NEEDED_INVALID,
  SLOT_START_INVALID,
  SLOT_TOO_LONG,
  SLOT_TOO_SHORT,
  SLOT_WINDOW_PASSED,
  SLOTS_TONIGHT_ONLY,
  neededBelowClaims,
  cancelledHeld,
  slotRefusalText,
  SLOT_TIME_HELD,
  SLOT_DUPLICATE,
} from '../src/lib/patrol-copy.ts';
import { COORDINATOR_LIMITS } from '../src/config/coordinator.ts';
import { applyCancel, applyEdit, applyRestore, validateNewSlot } from '../src/lib/slot-rules.ts';
import { NOW, TIME_ZONE, makeContext, makeSlot } from './helpers/slot-rules.ts';

const draft = {
  routeId: 'lakefront-south',
  startClock: '05:45',
  endClock: '07:15',
  needed: 2,
  kind: 'regular' as const,
};
const editContext = (claimCount = 0, now = NOW) => ({
  claimCount,
  now,
  limits: COORDINATOR_LIMITS,
  timeZone: TIME_ZONE,
  localDate: '2026-10-21',
});

describe('validateNewSlot', () => {
  it('builds a coordinator slot from clock times in the city zone', () => {
    const result = validateNewSlot(draft, makeContext());
    expect(result).toEqual({
      status: 'ok',
      slot: {
        id: 'slot-1',
        routeId: 'lakefront-south',
        nightOf: '2026-10-20',
        startsAt: '2026-10-21T10:45:00.000Z',
        endsAt: '2026-10-21T12:15:00.000Z',
        needed: 2,
        kind: 'regular',
        source: 'coordinator',
        createdBy: 'person-1',
        updatedAt: NOW.toISOString(),
      },
    });
  });

  const refusals: Array<[string, Partial<typeof draft>, string, string]> = [
    ['a malformed start', { startClock: '5:45' }, 'start', SLOT_START_INVALID],
    ['a malformed end', { endClock: '25:00' }, 'end', SLOT_END_INVALID],
    [
      'an end before the start',
      { startClock: '07:00', endClock: '06:00' },
      'end',
      SLOT_END_BEFORE_START,
    ],
    ['a window under 15 minutes', { endClock: '05:59' }, 'window', SLOT_TOO_SHORT],
    ['a window over 4 hours', { startClock: '04:00', endClock: '08:01' }, 'window', SLOT_TOO_LONG],
    ['needed 0', { needed: 0 }, 'needed', SLOT_NEEDED_INVALID],
    ['needed 21', { needed: 21 }, 'needed', SLOT_NEEDED_INVALID],
    ['needed 1.5', { needed: 1.5 }, 'needed', SLOT_NEEDED_INVALID],
    [
      'a window that has passed',
      { startClock: '01:00', endClock: '02:00' },
      'window',
      SLOT_WINDOW_PASSED,
    ],
  ];
  it.each(refusals)('refuses %s with its sentence', (_name, change, field, reason) => {
    expect(validateNewSlot({ ...draft, ...change }, makeContext())).toEqual({
      status: 'invalid',
      field,
      reason,
    });
  });

  it('accepts the limits exactly: 15 minutes, 4 hours, needed 1 and 20', () => {
    expect(validateNewSlot({ ...draft, endClock: '06:00' }, makeContext()).status).toBe('ok');
    expect(
      validateNewSlot({ ...draft, startClock: '04:00', endClock: '08:00' }, makeContext()).status,
    ).toBe('ok');
    expect(validateNewSlot({ ...draft, needed: 1 }, makeContext()).status).toBe('ok');
    expect(validateNewSlot({ ...draft, needed: 20 }, makeContext()).status).toBe('ok');
  });

  it('refuses a night that is not tonight', () => {
    expect(validateNewSlot(draft, makeContext({ isTonight: false }))).toEqual({
      status: 'invalid',
      field: 'night',
      reason: SLOTS_TONIGHT_ONLY,
    });
  });

  it('refuses a duplicate of a live slot but not of a cancelled one', () => {
    const existing = makeSlot({ id: 'other' });
    expect(validateNewSlot(draft, makeContext({ slots: [existing] }))).toEqual({
      status: 'duplicate',
    });
    const cancelled = makeSlot({ id: 'other', cancelledAt: NOW.toISOString() });
    expect(validateNewSlot(draft, makeContext({ slots: [cancelled] })).status).toBe('ok');
    const otherRoute = makeSlot({ id: 'other', routeId: 'elsewhere' });
    expect(validateNewSlot(draft, makeContext({ slots: [otherRoute] })).status).toBe('ok');
  });

  it('does not change the slot list it is given', () => {
    const slots = [
      makeSlot({
        id: 'other',
        startsAt: '2026-10-21T09:00:00.000Z',
        endsAt: '2026-10-21T10:00:00.000Z',
      }),
    ];
    const before = JSON.stringify(slots);
    validateNewSlot(draft, makeContext({ slots }));
    expect(JSON.stringify(slots)).toBe(before);
  });
});

describe('applyEdit', () => {
  it('raises needed at any time, even with claims', () => {
    const result = applyEdit(makeSlot(), { needed: 5 }, editContext(2));
    expect(result).toMatchObject({
      status: 'ok',
      slot: { needed: 5, updatedAt: NOW.toISOString() },
    });
  });

  it('refuses needed below the claim count with the count in the sentence', () => {
    expect(applyEdit(makeSlot({ needed: 5 }), { needed: 2 }, editContext(3))).toEqual({
      status: 'invalid',
      field: 'needed',
      reason: neededBelowClaims(3),
    });
    expect(neededBelowClaims(3)).toBe('3 people hold this slot. Choose 3 or more.');
  });

  it('refuses a time change on a held slot, but accepts the same times again', () => {
    expect(applyEdit(makeSlot(), { startClock: '06:00' }, editContext(1))).toEqual({
      status: 'has-claims',
    });
    expect(slotRefusalText('has-claims')).toBe(SLOT_TIME_HELD);
    const same = applyEdit(makeSlot(), { startClock: '05:45', endClock: '07:15' }, editContext(1));
    expect(same.status).toBe('ok');
  });

  it('moves the window of an unclaimed slot and checks the window rules', () => {
    const moved = applyEdit(makeSlot(), { startClock: '06:00' }, editContext(0));
    expect(moved).toMatchObject({ status: 'ok', slot: { startsAt: '2026-10-21T11:00:00.000Z' } });
    expect(applyEdit(makeSlot(), { startClock: '07:10' }, editContext(0))).toMatchObject({
      status: 'invalid',
      field: 'window',
      reason: SLOT_TOO_SHORT,
    });
  });

  it('refuses a malformed clock and an out-of-range needed', () => {
    expect(applyEdit(makeSlot(), { endClock: 'soon' }, editContext())).toMatchObject({
      field: 'end',
    });
    expect(applyEdit(makeSlot(), { startClock: 'x' }, editContext())).toMatchObject({
      field: 'start',
    });
    expect(applyEdit(makeSlot(), { needed: 21 }, editContext())).toMatchObject({ field: 'needed' });
  });

  it('refuses any change to an ended slot', () => {
    const after = new Date('2026-10-21T12:15:00.000Z');
    expect(applyEdit(makeSlot(), { needed: 3 }, editContext(0, after))).toEqual({
      status: 'ended',
    });
  });
});

describe('applyCancel and applyRestore', () => {
  it('cancels, then restores, keeping everything else', () => {
    const slot = makeSlot();
    const cancelled = applyCancel(slot, NOW);
    expect(cancelled).toMatchObject({
      status: 'ok',
      slot: { cancelledAt: NOW.toISOString(), updatedAt: NOW.toISOString() },
    });
    if (cancelled.status !== 'ok') throw new Error('expected ok');
    const restored = applyRestore(cancelled.slot, new Date(NOW.getTime() + 1000));
    expect(restored.status).toBe('ok');
    if (restored.status !== 'ok') throw new Error('expected ok');
    expect(restored.slot.cancelledAt).toBeUndefined();
    expect('cancelledAt' in restored.slot).toBe(false);
    expect({ ...restored.slot, updatedAt: slot.updatedAt }).toEqual(slot);
  });

  it('does not change the slot it is given', () => {
    const slot = makeSlot();
    applyCancel(slot, NOW);
    expect(slot).toEqual(makeSlot());
  });

  it('refuses to cancel or restore an ended slot', () => {
    const after = new Date('2026-10-21T13:00:00.000Z');
    expect(applyCancel(makeSlot(), after)).toEqual({ status: 'ended' });
    expect(applyRestore(makeSlot({ cancelledAt: NOW.toISOString() }), after)).toEqual({
      status: 'ended',
    });
  });

  it('has sentences for held cancelled slots and refusals', () => {
    expect(cancelledHeld(2)).toBe('2 people hold this slot. They see it as cancelled.');
    expect(slotRefusalText('duplicate')).toBe(SLOT_DUPLICATE);
  });
});
