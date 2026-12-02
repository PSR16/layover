import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { buildPasses, formatNightOf, passPosition } from '../src/lib/passes.ts';
const routes = [
  { id: 'a', name: 'Alpha', placeIds: ['place-one', 'place-two'], source: 'sample' as const },
  { id: 'b', name: 'Beta', placeIds: ['place-nine'], source: 'map' as const },
];
const slot = (id: string, routeId: string, start: string, source: 'sample' | 'map' = 'sample') => ({
  id,
  routeId,
  nightOf: '2026-11-26',
  startsAt: start,
  endsAt: '2026-11-27T14:00:00Z',
  needed: 2,
  kind: 'regular' as const,
  source,
});
const claim = (slotId: string, personId = 'me') => ({
  slotId,
  personId,
  claimedAt: '2026-11-27T00:00:00Z',
});
const build = (slots: ReturnType<typeof slot>[], claims = slots.map((entry) => claim(entry.id))) =>
  buildPasses({
    routes,
    slots,
    claims,
    personId: 'me',
    rows: [],
    names: { 'place-one': 'Hall One' },
    timeZone: 'America/Chicago',
  });
const EXPECTED_ORDER = ['d', 'b', 'c', 'a'];
const shuffles = (slots: ReturnType<typeof slot>[]) =>
  fastCheck.shuffledSubarray(slots, { minLength: slots.length });
const holds = (order: ReturnType<typeof slot>[]) =>
  build(order)
    .map((pass) => pass.slotId)
    .join() === EXPECTED_ORDER.join();
describe('boarding passes', () => {
  it('has one pass per held slot, for that person only', () => {
    const slots = [
      slot('s1', 'a', '2026-11-27T11:00:00Z'),
      slot('s2', 'b', '2026-11-27T12:00:00Z'),
    ];
    const passes = build(slots, [claim('s1'), claim('s2', 'someone-else')]);
    expect(passes.map((pass) => pass.slotId)).toEqual(['s1']);
  });
  it('starts at the first place, named when known', () => {
    expect(build([slot('s1', 'a', '2026-11-27T11:00:00Z')])[0].startText).toBe('Start: Hall One');
    expect(build([slot('s2', 'b', '2026-11-27T11:00:00Z')])[0].startText).toBe(
      'Start: Unnamed building',
    );
  });
  it('labels sample slots and routes, not map ones', () => {
    const [sample] = build([slot('s1', 'a', '2026-11-27T11:00:00Z')]);
    const [real] = build([slot('s2', 'b', '2026-11-27T11:00:00Z', 'map')]);
    expect(sample.isSample).toBe(true);
    expect(real.isSample).toBe(false);
  });
  it('writes the night date from the date alone, whatever the device zone', () => {
    expect(formatNightOf('2026-11-26')).toMatch(/26/);
  });
  it('orders by start time, then slot ID, for any input order', () => {
    const slots = [
      slot('c', 'a', '2026-11-27T11:00:00Z'),
      slot('b', 'a', '2026-11-27T11:00:00Z'),
      slot('a', 'b', '2026-11-27T12:00:00Z'),
      slot('d', 'b', '2026-11-27T10:00:00Z'),
    ];
    expect(build(slots).map((pass) => pass.slotId)).toEqual(EXPECTED_ORDER);
    expect(() => fastCheck.assert(fastCheck.property(shuffles(slots), holds))).not.toThrow();
  });
});
describe('pass position', () => {
  const slots = [
    slot('s1', 'a', '2026-11-27T11:00:00Z'),
    slot('s2', 'b', '2026-11-27T12:00:00Z'),
    slot('s3', 'a', '2026-11-27T13:00:00Z'),
  ];
  const input = (claims = slots.map((entry) => claim(entry.id))) => ({
    routes,
    slots,
    claims,
    personId: 'me',
  });
  it('counts the held slots that start earlier', () => {
    expect(passPosition(input(), 's1')).toBe(0);
    expect(passPosition(input(), 's2')).toBe(1);
    expect(passPosition(input(), 's3')).toBe(2);
  });
  it('ignores slots held by someone else', () => {
    expect(passPosition(input([claim('s1', 'x'), claim('s2'), claim('s3')]), 's3')).toBe(1);
  });
  it('puts a slot that is not held after all held slots', () => {
    expect(passPosition(input([claim('s1')]), 's3')).toBe(1);
  });
});
describe('cancelled slots (spec 4 R9)', () => {
  it('keep the pass and mark it cancelled; a live slot is not marked', () => {
    const live = slot('a', 'a', '2026-11-27T10:00:00Z');
    const dead = { ...slot('b', 'a', '2026-11-27T11:00:00Z'), cancelledAt: '2026-11-27T01:00:00Z' };
    const passes = build([live, dead]);
    expect(passes.map((pass) => [pass.slotId, pass.cancelled])).toEqual([
      ['a', false],
      ['b', true],
    ]);
  });
});
