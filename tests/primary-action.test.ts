import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { choosePrimary } from '../src/lib/primary-action.ts';

function expectGapOrRoute(ids: string[], winner: string | null) {
  const firstGap = ids.find((entry) => entry.startsWith('gap:'));
  if (firstGap) expect(winner).toBe(firstGap);
}

describe('choosePrimary (spec 4 R1)', () => {
  it('returns null with no candidate', () => {
    expect(choosePrimary([])).toBeNull();
  });
  it('prefers the open form, then an extra patrol, then a gap, then a route', () => {
    expect(choosePrimary(['route:a', 'gap:b', 'surge', 'editor'])).toBe('editor');
    expect(choosePrimary(['route:a', 'gap:b', 'surge'])).toBe('surge');
    expect(choosePrimary(['route:a', 'gap:b', 'gap:c'])).toBe('gap:b');
    expect(choosePrimary(['route:a', 'route:b'])).toBe('route:a');
  });
  it('ignores IDs it does not know', () => {
    expect(choosePrimary(['something', 'route:a'])).toBe('route:a');
    expect(choosePrimary(['something'])).toBeNull();
  });

  const id = fastCheck.oneof(
    fastCheck.constant('editor'),
    fastCheck.constant('surge'),
    fastCheck.string({ maxLength: 4 }).map((rest) => `gap:${rest}`),
    fastCheck.string({ maxLength: 4 }).map((rest) => `route:${rest}`),
  );
  it('Property: the winner is one of the candidates, and a higher kind always beats a lower one', () => {
    // **Validates: Requirements 1**
    fastCheck.assert(
      fastCheck.property(fastCheck.array(id, { maxLength: 12 }), (ids) => {
        const winner = choosePrimary(ids);
        if (ids.length === 0) return winner === null;
        expect(ids).toContain(winner);
        if (ids.includes('editor')) expect(winner).toBe('editor');
        else if (ids.includes('surge')) expect(winner).toBe('surge');
        else expectGapOrRoute(ids, winner);
        return true;
      }),
      { numRuns: 200 },
    );
  });
});
