import { describe, it, expect } from 'vitest';
import { buildGapRows } from '../src/lib/gap-rows.ts';
import { fakeRanked } from './helpers/route-risk.ts';
import { gapClaim, gapSlot, minuteAt, WINDOW } from './helpers/gaps.ts';

const routes = [
  { id: 'a', name: 'Route a', placeIds: ['pa'], source: 'sample' as const },
  { id: 'b', name: 'Route b', placeIds: ['pb'], source: 'sample' as const },
  { id: 'c', name: 'Route c', placeIds: ['nowhere'], source: 'sample' as const },
];
const ranked = [fakeRanked('pa', 'elevated'), fakeRanked('pb', 'high')];
const base = {
  routes,
  ranked,
  window: WINDOW,
  now: new Date(minuteAt(-30)),
  timeZone: 'America/Chicago',
};

describe('buildGapRows', () => {
  it('orders rows high, elevated, then not rated, and names each route', () => {
    const rows = buildGapRows({ ...base, slots: [], claims: [] });
    expect(rows.map((row) => [row.routeName, row.level, row.sentence])).toEqual([
      ['Route b', 'high', 'No slot posted'],
      ['Route a', 'elevated', 'No slot posted'],
      ['Route c', null, 'No slot posted'],
    ]);
  });
  it('offers Add slot only where no slot is posted', () => {
    const slots = [gapSlot('s1', 'a', [0, 120])];
    const rows = buildGapRows({ ...base, slots, claims: [] });
    const byRoute = new Map(rows.map((row) => [row.routeName, row.canAdd]));
    expect([...byRoute]).toEqual([
      ['Route b', true],
      ['Route a', false],
      ['Route c', true],
    ]);
  });
  it('lists a short slot with the number still needed, and a covered route not at all', () => {
    const slots = [
      gapSlot('s1', 'a', [0, 120], { needed: 3 }),
      gapSlot('s2', 'b', [0, 120], { needed: 1 }),
      gapSlot('s3', 'c', [0, 120], { needed: 1 }),
    ];
    const claims = [gapClaim('s1', 'p1'), gapClaim('s2', 'p1'), gapClaim('s3', 'p2')];
    const rows = buildGapRows({ ...base, slots, claims });
    expect(rows.map((row) => row.sentence)).toEqual(['2 more needed']);
  });
  it('never counts a cancelled slot as coverage', () => {
    const slots = [gapSlot('s1', 'a', [0, 120], { needed: 1, cancelledAt: minuteAt(-20) })];
    const claims = [gapClaim('s1', 'p1')];
    const rows = buildGapRows({ ...base, routes: [routes[0]], slots, claims });
    expect(rows.map((row) => row.sentence)).toEqual(['No slot posted']);
  });
  it('returns no rows once the window has ended', () => {
    const later = new Date(minuteAt(200));
    expect(buildGapRows({ ...base, now: later, slots: [], claims: [] })).toEqual([]);
  });
  it('drops a leftover of under a minute between a slot and the window edge', () => {
    const edge = new Date(Date.parse(minuteAt(120)) - 20_000).toISOString();
    const slots = [{ ...gapSlot('s1', 'a', [0, 120]), endsAt: edge }];
    const rows = buildGapRows({ ...base, routes: [routes[0]], slots, claims: [] });
    expect(rows.map((row) => row.sentence)).toEqual(['No volunteer']);
  });
  it('says which of two short rows on one route is the extra patrol', () => {
    const regular = gapSlot('s1', 'a', [0, 120], { needed: 2 });
    const surge = gapSlot('s2', 'a', [0, 120], { needed: 2, kind: 'surge' });
    const claims = [gapClaim('s1', 'p1'), gapClaim('s2', 'p1')];
    const rows = buildGapRows({ ...base, routes: [routes[0]], slots: [regular, surge], claims });
    expect(rows.map((row) => row.routeName).sort()).toEqual(['Route a', 'Route a, extra patrol']);
  });
});
