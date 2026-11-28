import { it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { rankRoutes, routeLevel } from '../src/lib/route-risk.ts';
import type { RiskLevel } from '../src/lib/types.ts';
import { fakeRanked } from './helpers/route-risk.ts';

const LEVELS: RiskLevel[] = ['low', 'elevated', 'high'];
const levelNumber = (level: RiskLevel | null) => (level === null ? -1 : LEVELS.indexOf(level));
const levelArb = fastCheck.constantFrom(...LEVELS);
const idArb = fastCheck.constantFrom('a', 'b', 'c', 'd', 'e', 'f');
const rankedArb = fastCheck
  .uniqueArray(fastCheck.tuple(idArb, levelArb), { selector: ([id]) => id })
  .map((pairs) => pairs.map(([id, level]) => fakeRanked(id, level, ['x', 'y', 'z'])));
const placeIdsArb = fastCheck.array(idArb, { maxLength: 8 });
const asRoute = (placeIds: string[]) => ({
  id: 'route',
  name: 'route',
  placeIds,
  source: 'sample' as const,
});
const runs = { numRuns: 200 };

// Feature: slots-and-volunteer-journey, Property 7
it('route level equals the highest scored place level', () => {
  const property = fastCheck.property(rankedArb, placeIdsArb, (ranked, placeIds) => {
    const levels = ranked
      .filter((entry) => placeIds.includes(String(entry.candidate.place.id)))
      .map((entry) => levelNumber(entry.level));
    const result = routeLevel(asRoute(placeIds), ranked);
    expect(levelNumber(result.level)).toBe(Math.max(-1, ...levels));
  });
  fastCheck.assert(property, runs);
});

it('unscored places never change the route level', () => {
  const property = fastCheck.property(rankedArb, placeIdsArb, (ranked, placeIds) => {
    const before = routeLevel(asRoute(placeIds), ranked).level;
    const after = routeLevel(asRoute([...placeIds, 'unscored-1', 'unscored-2']), ranked).level;
    expect(after).toBe(before);
  });
  fastCheck.assert(property, runs);
});

it('removing a place never raises the route level', () => {
  const property = fastCheck.property(rankedArb, placeIdsArb, (ranked, placeIds) => {
    const full = routeLevel(asRoute(placeIds), ranked).level;
    const fewer = routeLevel(asRoute(placeIds.slice(1)), ranked).level;
    expect(levelNumber(fewer)).toBeLessThanOrEqual(levelNumber(full));
  });
  fastCheck.assert(property, runs);
});

it('gives at most two reasons', () => {
  const property = fastCheck.property(rankedArb, placeIdsArb, (ranked, placeIds) => {
    expect(routeLevel(asRoute(placeIds), ranked).reasons.length).toBeLessThanOrEqual(2);
  });
  fastCheck.assert(property, runs);
});

const entryArb = fastCheck.record({
  key: fastCheck.string({ minLength: 1, maxLength: 3 }),
  level: fastCheck.constantFrom<RiskLevel | null>(null, ...LEVELS),
  start: fastCheck.constantFrom<string | null>(null, '2026-01-01T05:00Z', '2026-01-01T06:00Z'),
});
const entriesArb = fastCheck.uniqueArray(entryArb, { selector: (item) => item.key });
type Item = { key: string; level: RiskLevel | null; start: string | null };
const rankItems = (items: Item[]) =>
  rankRoutes(
    items.map((item) => ({ ...item, route: { ...asRoute([]), id: item.key } })),
    (item) => item.start,
  );

it('route order is the same for any input order', () => {
  const property = fastCheck.property(entriesArb, fastCheck.nat(), (items, seed) => {
    const turn = seed % Math.max(items.length, 1);
    const shuffled = [...items.slice(turn), ...items.slice(0, turn)].reverse();
    expect(rankItems(shuffled).map((item) => item.key)).toEqual(
      rankItems(items).map((item) => item.key),
    );
  });
  fastCheck.assert(property, runs);
});

it('route levels never rise down the list', () => {
  const property = fastCheck.property(entriesArb, (items) => {
    const levels = rankItems(items).map((item) => levelNumber(item.level));
    expect(levels).toEqual([...levels].sort((first, second) => second - first));
  });
  fastCheck.assert(property, runs);
});
