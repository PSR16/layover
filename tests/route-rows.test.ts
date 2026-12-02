import { describe, it, expect } from 'vitest';
import { listNotice, buildRouteRows } from '../src/lib/route-rows.ts';
import { fakeRanked } from './helpers/route-risk.ts';
const slot = (id, needed = 1, endsAt = '2026-11-27T13:00:00Z') => ({
  id,
  routeId: 'r1',
  nightOf: '2026-11-26',
  startsAt: '2026-11-27T11:00:00Z',
  endsAt,
  needed,
  kind: 'regular',
  source: 'sample',
});
const claim = (slotId) => ({ slotId, personId: 'p', claimedAt: '2026-11-27T00:00:00Z' });
const now = new Date('2026-11-27T03:00:00Z');
describe('listNotice', () => {
  it('names the replay rule on a replay night, before anything else', () => {
    expect(listNotice([slot('a')], [], now, true)).toMatch(
      /^Slots are offered for tonight only\.$/,
    );
  });
  it('says nothing while a slot is open', () => {
    expect(listNotice([slot('a'), slot('b')], [claim('a')], now, false)).toBeNull();
  });
  it('tells apart no slots, all full and all ended', () => {
    expect(listNotice([], [], now, false)).toMatch(/No slots posted/);
    expect(listNotice([slot('a')], [claim('a')], now, false)).toMatch(/All slots are filled/);
    const later = new Date('2026-11-27T14:00:00Z');
    expect(listNotice([slot('a')], [], later, false)).toMatch(/patrols have ended/);
  });
});
describe('buildRouteRows', () => {
  const route = { id: 'r1', name: 'One', placeIds: ['x'], source: 'sample' };
  const build = (slots, claims = []) =>
    buildRouteRows({
      routes: [route],
      slots,
      claims,
      ranked: [],
      names: {},
      now,
      timeZone: 'America/Chicago',
    })[0];
  it('gives a status word only when no slot is open', () => {
    expect(build([slot('a', 2)], [claim('a')]).statusText).toBeNull();
    expect(build([slot('a')], [claim('a')]).statusText).toBe('Fully staffed');
    expect(build([]).statusText).toBe('No slots posted');
  });
  it('counts staffing, not birds', () => {
    expect(build([slot('a', 2)], [claim('a')]).slotLines[0].filledText).toBe('1 of 2 filled');
  });
});
describe('buildRouteRows order and labels', () => {
  const routes = ['a', 'b', 'c'].map((id) => ({ id, name: id, placeIds: [id], source: 'sample' }));
  const input = (ranked, slots = []) => ({
    routes,
    slots,
    claims: [],
    ranked,
    names: {},
    now,
    timeZone: 'America/Chicago',
  });
  it('puts the highest level first and a route with no rated place last', () => {
    const ranked = [fakeRanked('a', 'low'), fakeRanked('c', 'high')];
    expect(buildRouteRows(input(ranked)).map((row) => row.route.id)).toEqual(['c', 'a', 'b']);
  });
  it('breaks a tie by the earliest open window, then by route ID', () => {
    const ranked = ['a', 'b', 'c'].map((id) => fakeRanked(id, 'elevated'));
    const later = { ...slot('s-b'), routeId: 'b', startsAt: '2026-11-27T10:00:00Z' };
    const earlier = { ...slot('s-c'), routeId: 'c', startsAt: '2026-11-27T09:00:00Z' };
    expect(buildRouteRows(input(ranked, [later, earlier])).map((row) => row.route.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
  });
  it('marks only sample routes and sample slots as sample data', () => {
    const mapRoute = { id: 'm', name: 'M', placeIds: ['m'], source: 'map' };
    const mapSlot = { ...slot('s-m'), routeId: 'm', source: 'map' };
    const rows = buildRouteRows({ ...input([]), routes: [mapRoute], slots: [mapSlot] });
    expect(rows[0].isSample).toBe(false);
    expect(
      buildRouteRows({
        ...input([]),
        routes: [mapRoute],
        slots: [slot('s-x')].map((entry) => ({ ...entry, routeId: 'm' })),
      })[0].isSample,
    ).toBe(true);
  });
});
it('marks a sample route as sample data even when its slots come from the map', () => {
  const route = { id: 'r1', name: 'One', placeIds: ['x'], source: 'sample' };
  const mapSlot = { ...slot('s-1'), source: 'map' };
  const [row] = buildRouteRows({
    routes: [route],
    slots: [mapSlot],
    claims: [],
    ranked: [],
    names: {},
    now,
    timeZone: 'America/Chicago',
  });
  expect(row.isSample).toBe(true);
});

describe('buildRouteRows for a person', () => {
  const routes = [
    { id: 'r1', name: 'One', placeIds: ['x'], source: 'sample' as const },
    { id: 'r2', name: 'Two', placeIds: ['y'], source: 'sample' as const },
  ];
  const slots = [slot('a', 2), { ...slot('b', 2), routeId: 'r2' }];
  const build = (claims: ReturnType<typeof claim>[], personId?: string) =>
    buildRouteRows({
      routes,
      slots,
      claims,
      ranked: [],
      names: {},
      now,
      timeZone: 'America/Chicago',
      personId,
    });
  const linesOf = (rows: ReturnType<typeof build>, routeId: string) =>
    rows.find((row) => row.route.id === routeId)?.slotLines ?? [];
  it('marks the slot the person holds and blocks an overlapping one with the reason', () => {
    const rows = build([{ ...claim('a'), personId: 'me' }], 'me');
    expect(linesOf(rows, 'r1')[0].mine).toBe(true);
    expect(linesOf(rows, 'r1')[0].holdText).toBeNull();
    expect(linesOf(rows, 'r2')[0].mine).toBe(false);
    expect(linesOf(rows, 'r2')[0].holdText).toMatch(/^You already have One, /);
  });
  it('keeps a held slot on screen when it is full, and says nothing about holds without a person', () => {
    const full = build(
      [
        { ...claim('a'), personId: 'me' },
        { ...claim('a'), personId: 'you' },
      ],
      'me',
    );
    expect(linesOf(full, 'r1')[0].mine).toBe(true);
    const anonymous = build([{ ...claim('a'), personId: 'me' }]);
    expect(linesOf(anonymous, 'r2')[0].holdText).toBeNull();
    expect(linesOf(anonymous, 'r1')[0].mine).toBe(false);
  });
});

describe('cancelled slots', () => {
  const cancelled = { ...slot('a'), cancelledAt: '2026-11-27T01:00:00Z' };
  it('never make the list claimable and read as no slots when alone', () => {
    expect(listNotice([cancelled], [], now, false)).toMatch(/No slots posted/);
    expect(listNotice([cancelled, slot('b')], [], now, false)).toBeNull();
  });
  it('leave a cancelled slot the person holds out of the slot lines', () => {
    const rows = buildRouteRows({
      routes: [{ id: 'r1', name: 'One', placeIds: ['x'], source: 'map' }],
      slots: [cancelled, slot('b', 1)],
      claims: [{ ...claim('a'), personId: 'me' }],
      personId: 'me',
      ranked: [],
      names: {},
      now,
      timeZone: 'America/Chicago',
    } as never);
    expect(rows[0].slotLines.map((line) => line.id)).toEqual(['b']);
  });
  it('coordinator slots are not labelled sample data', () => {
    const posted = { ...slot('c'), source: 'coordinator' };
    const rows = buildRouteRows({
      routes: [{ id: 'r1', name: 'One', placeIds: ['x'], source: 'map' }],
      slots: [posted],
      claims: [],
      ranked: [],
      names: {},
      now,
      timeZone: 'America/Chicago',
    } as never);
    expect(rows[0].slotLines[0].isSample).toBe(false);
  });
});
describe('buildRouteRows reason split (spec 4 R26)', () => {
  const route = { id: 'r1', name: 'One', placeIds: ['x'], source: 'sample' };
  const build = (nightReasons) =>
    buildRouteRows({
      routes: [route],
      slots: [],
      claims: [],
      ranked: [fakeRanked('x', 'high', ['Wind', 'Lit glass', 'Trees nearby'])],
      names: {},
      now,
      timeZone: 'America/Chicago',
      nightReasons,
    })[0];
  it('keeps every reason when no night reasons are given', () => {
    expect(build(undefined).reasons).toEqual(['Wind', 'Lit glass']);
  });
  it('drops night-wide reasons and looks past them for place-specific ones', () => {
    const row = build(['Wind', 'Lit glass']);
    expect(row.reasons).toEqual(['Trees nearby']);
    expect(row.fromTonightText).toBeUndefined();
  });
  it('says the rating comes from tonight when every reason is night-wide', () => {
    const row = build(['Wind', 'Lit glass', 'Trees nearby']);
    expect(row.reasons).toEqual([]);
    expect(row.fromTonightText).toBe("Rated from tonight's conditions.");
  });
});
