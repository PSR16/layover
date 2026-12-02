import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { placeSpecificReasons, splitReasons } from '../src/lib/reason-split.ts';
describe('splitReasons', () => {
  it('drops route reasons the night panel already states', () => {
    const result = splitReasons(
      ['Heavy migration', 'Wind from the south'],
      ['Wind from the south', 'Lit glass'],
    );
    expect(result).toEqual({
      night: ['Heavy migration', 'Wind from the south'],
      route: ['Lit glass'],
    });
  });
  it('keeps at most two place-specific reasons', () => {
    expect(splitReasons([], ['a', 'b', 'c']).route).toEqual(['a', 'b']);
  });
  it('returns an empty route list when every reason is night-wide', () => {
    expect(splitReasons(['a'], ['a']).route).toEqual([]);
  });
  it('does not change its inputs', () => {
    const night = ['a'];
    const route = ['a', 'b'];
    splitReasons(night, route);
    expect([night, route]).toEqual([['a'], ['a', 'b']]);
  });
});
// Feature: 04-coordinator-tools, Property 12: Reason split is lossless
describe('reason split properties', () => {
  const reasons = fastCheck.array(fastCheck.constantFrom('a', 'b', 'c', 'd', 'e', 'f'), {
    maxLength: 8,
  });
  it('lists each reason once, in the night list or the route list', () => {
    fastCheck.assert(
      fastCheck.property(reasons, reasons, (night, route) => {
        const split = splitReasons(night, route);
        const full = placeSpecificReasons(night, route);
        expect(split.night).toEqual(night);
        for (const reason of split.route) expect(night).not.toContain(reason);
        expect(new Set(split.route).size).toBe(split.route.length);
        for (const reason of route) {
          expect(night.includes(reason) || full.includes(reason)).toBe(true);
          expect(night.includes(reason) && full.includes(reason)).toBe(false);
        }
        expect(split.route).toEqual(full.slice(0, 2));
      }),
      { numRuns: 200 },
    );
  });
});
