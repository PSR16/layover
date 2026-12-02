import { describe, it, expect } from 'vitest';
import type { Gap } from '../src/lib/coverage-gaps.ts';
import { COORDINATOR_LIMITS } from '../src/config/coordinator.ts';
import { suggestSurge, suggestionText, type SurgeInput } from '../src/lib/surge-suggestions.ts';
import type { RiskLevel } from '../src/lib/types.ts';
import { gapSlot, minuteAt, WINDOW } from './helpers/gaps.ts';

function gapOn(routeId: string): Gap {
  return { routeId, kind: 'no-slot', startsAt: WINDOW.startsAt, endsAt: WINDOW.endsAt };
}
function input(overrides: Partial<SurgeInput> = {}, routeCount = 3): SurgeInput {
  const ids = ['r1', 'r2', 'r3', 'r4', 'r5'].slice(0, routeCount);
  return {
    isTonight: true,
    nightLevel: 'high',
    nightSample: false,
    gaps: ids.map(gapOn),
    routeLevels: new Map<string, RiskLevel | null>(ids.map((id) => [id, 'high'])),
    slots: [],
    window: WINDOW,
    config: COORDINATOR_LIMITS,
    ...overrides,
  };
}

describe('suggestSurge (spec 4 R22)', () => {
  it('suggests nothing when the night is not tonight', () => {
    expect(suggestSurge(input({ isTonight: false }))).toEqual([]);
  });
  it('suggests nothing on an elevated, low or unrated night', () => {
    for (const nightLevel of ['elevated', 'low', null] as const) {
      expect(suggestSurge(input({ nightLevel }))).toEqual([]);
    }
  });
  it('suggests one per high route with a gap on a high night', () => {
    const found = suggestSurge(input({}, 1));
    expect(found).toEqual([
      {
        routeId: 'r1',
        startsAt: WINDOW.startsAt,
        endsAt: WINDOW.endsAt,
        needed: 2,
        sample: false,
      },
    ]);
  });
  it('stops at 3 with 5 routes with gaps', () => {
    expect(suggestSurge(input({}, 5)).map((entry) => entry.routeId)).toEqual(['r1', 'r2', 'r3']);
  });
  it('keeps gap order and gives a route only once', () => {
    const gaps = [gapOn('r2'), gapOn('r1'), gapOn('r2')];
    expect(suggestSurge(input({ gaps })).map((entry) => entry.routeId)).toEqual(['r2', 'r1']);
  });
  it('skips routes that are not rated high or have no gap', () => {
    const routeLevels = new Map<string, RiskLevel | null>([
      ['r1', 'elevated'],
      ['r2', null],
      ['r3', 'high'],
    ]);
    expect(suggestSurge(input({ routeLevels })).map((entry) => entry.routeId)).toEqual(['r3']);
    expect(suggestSurge(input({ gaps: [] }))).toEqual([]);
  });
  it('skips a route that already has an extra patrol for the window', () => {
    const surge = gapSlot('s1', 'r1', [0, 120], { kind: 'surge' });
    const cancelled = gapSlot('s2', 'r2', [0, 120], { kind: 'surge', cancelledAt: minuteAt(-5) });
    const regular = gapSlot('s3', 'r3', [0, 120]);
    const found = suggestSurge(input({ slots: [surge, cancelled, regular] }));
    expect(found.map((entry) => entry.routeId)).toEqual(['r2', 'r3']);
  });
  it('labels suggestions as sample while the night uses sample data', () => {
    expect(suggestSurge(input({ nightSample: true }, 1))[0].sample).toBe(true);
  });
});

describe('suggestionText (spec 4 R23)', () => {
  it('names the risk word, the route and the window only', () => {
    const [first] = suggestSurge(
      input({ window: { startsAt: '2026-10-21T10:45:00Z', endsAt: '2026-10-21T12:15:00Z' } }, 1),
    );
    // The device's hour cycle decides whether "AM" follows the end time.
    expect(suggestionText(first, 'Lakefront south', 'America/Chicago')).toMatch(
      /^Tonight is rated high\. Extra patrol for Lakefront south, 5:45 to 7:15(\s?AM)?\.$/,
    );
  });
});
