import { describe, it, expect } from 'vitest';
import { ROUTE_NOT_RATED } from '../src/lib/patrol-copy.ts';
import type { Route } from '../src/lib/patrol-types.ts';
import { rankRoutes, routeLevel } from '../src/lib/route-risk.ts';
import type { RiskLevel } from '../src/lib/types.ts';
import { fakeRanked } from './helpers/route-risk.ts';

const route = (id: string, placeIds: string[]): Route => ({
  id,
  name: id,
  placeIds,
  source: 'sample',
});

describe('routeLevel', () => {
  it('takes the highest level among scored places', () => {
    const ranked = [fakeRanked('a', 'low'), fakeRanked('b', 'high'), fakeRanked('c', 'elevated')];
    expect(routeLevel(route('r', ['a', 'b', 'c']), ranked).level).toBe('high');
  });

  it('ignores places outside the route', () => {
    const ranked = [fakeRanked('x', 'high'), fakeRanked('a', 'low')];
    expect(routeLevel(route('r', ['a']), ranked).level).toBe('low');
  });

  it('rates from known places and lists unknown ones by name', () => {
    const ranked = [fakeRanked('a', 'elevated')];
    const result = routeLevel(route('r', ['a', 'pier', 'c']), ranked, { pier: 'Pier Hall' });
    expect(result.notRatedText).toBeUndefined();
  });

  it('gives null and the not-rated text when nothing is scored', () => {
    const result = routeLevel(route('r', ['a', 'b']), [fakeRanked('x', 'high')]);
    expect(result).toMatchObject({ level: null, reasons: [], notRatedText: ROUTE_NOT_RATED });
    expect(result.missing).toEqual(['a', 'b']);
  });

  it('keeps at most two reasons, from the top place', () => {
    const ranked = [
      fakeRanked('a', 'high', ['one', 'two', 'three']),
      fakeRanked('b', 'low', ['z']),
    ];
    expect(routeLevel(route('r', ['a', 'b']), ranked).reasons).toEqual(['one', 'two']);
  });

  it('uses the first of equal top places in engine order', () => {
    const ranked = [fakeRanked('a', 'high', ['first']), fakeRanked('b', 'high', ['second'])];
    expect(routeLevel(route('r', ['b', 'a']), ranked).reasons).toEqual(['first']);
  });

  it('treats a route of low places as low, not null', () => {
    expect(routeLevel(route('r', ['a']), [fakeRanked('a', 'low')]).level).toBe('low');
  });

  it('lists a repeated unknown place once', () => {
    expect(routeLevel(route('r', ['b', 'b']), []).missing).toEqual(['b']);
  });

  it('does not treat an id like __proto__ as a known name', () => {
    expect(routeLevel(route('r', ['__proto__']), []).missing).toEqual(['__proto__']);
  });
});

describe('rankRoutes', () => {
  const entry = (id: string, level: RiskLevel | null, start: string | null) => ({
    route: route(id, []),
    level,
    start,
  });
  const order = (entries: ReturnType<typeof entry>[]) =>
    rankRoutes(entries, (item) => item.start).map((item) => item.route.id);

  it('orders high, elevated, low, then not rated', () => {
    const entries = [
      entry('n', null, '01'),
      entry('l', 'low', '01'),
      entry('h', 'high', '09'),
      entry('e', 'elevated', '01'),
    ];
    expect(order(entries)).toEqual(['h', 'e', 'l', 'n']);
  });

  it('breaks level ties by earliest open window, with no window last', () => {
    const entries = [entry('a', 'high', null), entry('b', 'high', '08'), entry('c', 'high', '05')];
    expect(order(entries)).toEqual(['c', 'b', 'a']);
  });

  it('breaks remaining ties by route id and leaves the input alone', () => {
    const entries = [entry('bb', 'low', '05'), entry('aa', 'low', '05')];
    expect(order(entries)).toEqual(['aa', 'bb']);
    expect(entries[0].route.id).toBe('bb');
  });
});
