import { describe, it, expect } from 'vitest';
import { formatWindow } from '../src/lib/slot-windows.ts';
import { describeSlot, refusalText } from '../src/lib/claim-message.ts';
const route = { id: 'r1', name: 'Lakefront south', placeIds: ['x'], source: 'sample' as const };
const slot = {
  id: 's1',
  routeId: 'r1',
  nightOf: '2026-11-26',
  startsAt: '2026-11-27T11:45:00Z',
  endsAt: '2026-11-27T13:15:00Z',
  needed: 1,
  kind: 'regular' as const,
  source: 'sample' as const,
};
const windowText = formatWindow(slot.startsAt, slot.endsAt, 'America/Chicago');
const lookup = { slots: [slot], routes: [route], timeZone: 'America/Chicago' };
describe('claim messages', () => {
  it('describes a slot by route name and window in the city time zone', () => {
    expect(describeSlot(lookup, 's1')).toEqual({
      routeName: 'Lakefront south',
      windowText,
    });
    expect(describeSlot(lookup, 'nope')).toBeNull();
  });
  it('has one sentence for each refusal and none for a success', () => {
    expect(refusalText({ status: 'full' }, lookup)).toBe(
      'This slot was just filled. Pick another.',
    );
    expect(refusalText({ status: 'ended' }, lookup)).toBe('This slot has ended.');
    expect(refusalText({ status: 'unknown-slot' }, lookup)).toMatch(/no longer listed/);
    expect(refusalText({ status: 'storage-failed' }, lookup)).toMatch(/Could not save/);
    expect(refusalText({ status: 'released' }, lookup)).toBeNull();
    const claim = { slotId: 's1', personId: 'p', claimedAt: '2026-11-27T00:00:00Z' };
    expect(refusalText({ status: 'claimed', claim }, lookup)).toBeNull();
  });
  it('names the held slot on an overlap, and still speaks when it is not listed', () => {
    expect(refusalText({ status: 'overlap', heldSlotId: 's1' }, lookup)).toBe(
      `You already have Lakefront south, ${windowText}.`,
    );
    expect(refusalText({ status: 'overlap', heldSlotId: 'gone' }, lookup)).toBe(
      'You already have another slot at this time.',
    );
  });
  it('says a cancelled slot was cancelled', () => {
    expect(refusalText({ status: 'cancelled' }, lookup)).toBe('This slot was cancelled.');
  });
});
