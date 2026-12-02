import { describe, it, expect } from 'vitest';
import { slotState } from '../src/lib/slot-state.ts';

const slot = {
  id: 's1',
  routeId: 'r1',
  nightOf: '2026-10-20',
  startsAt: '2026-10-21T10:45:00.000Z',
  endsAt: '2026-10-21T12:15:00.000Z',
  needed: 2,
  kind: 'regular',
  source: 'sample',
};
const claim = (personId, slotId = 's1') => ({
  slotId,
  personId,
  claimedAt: '2026-10-20T12:00:00.000Z',
});
const before = new Date('2026-10-21T09:00:00Z');

describe('slotState', () => {
  it('is open with no claims', () => {
    expect(slotState(slot, [], before)).toBe('open');
  });
  it('is open with room left', () => {
    expect(slotState(slot, [claim('a')], before)).toBe('open');
  });
  it('is full when claims reach needed', () => {
    expect(slotState(slot, [claim('a'), claim('b')], before)).toBe('full');
  });
  it('ignores claims on other slots', () => {
    expect(slotState(slot, [claim('a', 'other'), claim('b', 'other')], before)).toBe('open');
  });
  it('is ended exactly at endsAt and open one millisecond before', () => {
    expect(slotState(slot, [], new Date(Date.parse(slot.endsAt) - 1))).toBe('open');
    expect(slotState(slot, [], new Date(slot.endsAt))).toBe('ended');
  });
  it('reports ended before full', () => {
    const after = new Date('2026-10-21T13:00:00Z');
    expect(slotState(slot, [claim('a'), claim('b')], after)).toBe('ended');
  });
  it('reports a cancelled slot as cancelled, never open, even when ended or full', () => {
    const cancelled = { ...slot, cancelledAt: '2026-10-21T08:00:00.000Z' };
    expect(slotState(cancelled, [], before)).toBe('cancelled');
    expect(slotState(cancelled, [claim('a'), claim('b')], before)).toBe('cancelled');
    expect(slotState(cancelled, [], new Date('2026-10-21T13:00:00Z'))).toBe('cancelled');
  });
});
