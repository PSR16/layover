import { describe, it, expect } from 'vitest';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { buildOrgRoutes } from '../src/lib/org-routes-model.ts';
import type { Claim, Slot } from '../src/lib/patrol-types.ts';

const NOW = new Date('2026-11-27T03:00:00Z');
const slot = (patch: Partial<Slot> = {}): Slot => ({
  id: 's1',
  routeId: 'lakefront-south',
  nightOf: '2026-11-26',
  startsAt: '2026-11-27T11:45:00.000Z',
  endsAt: '2026-11-27T13:15:00.000Z',
  needed: 2,
  kind: 'regular',
  source: 'coordinator',
  ...patch,
});
const claim = (personId: string, slotId = 's1'): Claim => ({ slotId, personId, claimedAt: 'x' });

function lines(slots: Slot[], claims: Claim[] = [], now = NOW) {
  const rows = buildOrgRoutes({
    routes: SAMPLE_ROUTES,
    slots,
    claims,
    ranked: [],
    nightReasons: [],
    now,
    timeZone: 'America/Chicago',
  });
  return rows.find((entry) => entry.row.route.id === 'lakefront-south')?.slots ?? [];
}

describe('buildOrgRoutes', () => {
  it('lists every route, with its slots by start time', () => {
    const rows = buildOrgRoutes({
      routes: SAMPLE_ROUTES,
      slots: [slot({ id: 'b', startsAt: '2026-11-27T12:00:00.000Z' }), slot({ id: 'a' })],
      claims: [],
      ranked: [],
      nightReasons: [],
      now: NOW,
      timeZone: 'America/Chicago',
    });
    expect(rows).toHaveLength(SAMPLE_ROUTES.length);
    expect(
      rows.find((entry) => entry.row.route.id === 'lakefront-south')?.slots.map((line) => line.id),
    ).toEqual(['a', 'b']);
  });
  it('words the state and counts claims', () => {
    expect(lines([slot()])[0]).toMatchObject({ stateWord: 'Open', filledText: '0 of 2 filled' });
    expect(lines([slot()], [claim('a'), claim('b')])[0]).toMatchObject({
      stateWord: 'Full',
      filledText: '2 of 2 filled',
    });
    expect(lines([slot({ cancelledAt: NOW.toISOString() })])[0]).toMatchObject({
      stateWord: 'Cancelled',
      cancelled: true,
    });
  });
  it('says a cancelled slot with claims is still held, and an ended slot is Ended', () => {
    const held = lines([slot({ cancelledAt: NOW.toISOString() })], [claim('a')])[0];
    expect(held.heldText).toBe('1 person holds this slot. They see it as cancelled.');
    const after = new Date('2026-11-27T14:00:00Z');
    const ended = lines([slot({ cancelledAt: NOW.toISOString() })], [claim('a')], after)[0];
    expect(ended).toMatchObject({ stateWord: 'Ended', ended: true, heldText: null });
  });
  it('gives the form its starting clock text in the city time zone', () => {
    expect(lines([slot()])[0]).toMatchObject({ startClock: '05:45', endClock: '07:15' });
  });
});
