import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { placeSpecificReasons, splitReasons } from '../src/lib/reason-split.ts';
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
