import { describe, it, expect } from 'vitest';
import type { Gap } from '../src/lib/coverage-gaps.ts';
import { gapClockTimes, gapKey, gapSentence, gapWindowText } from '../src/lib/gap-display.ts';

const gap = (extra: Partial<Gap> = {}): Gap => ({
  routeId: 'r1',
  kind: 'no-slot',
  startsAt: '2026-11-27T11:45:00.000Z',
  endsAt: '2026-11-27T13:15:00.000Z',
  ...extra,
});

describe('gapSentence', () => {
  it('uses the three plain sentences', () => {
    expect(gapSentence(gap())).toBe('No slot posted');
    expect(gapSentence(gap({ kind: 'no-volunteer' }))).toBe('No volunteer');
    expect(gapSentence(gap({ kind: 'short', stillNeeded: 1 }))).toBe('1 more needed');
    expect(gapSentence(gap({ kind: 'short', stillNeeded: 3 }))).toBe('3 more needed');
  });
});

describe('gapWindowText', () => {
  it('writes the window in the city time zone', () => {
    expect(gapWindowText(gap(), 'America/Chicago', 'en-US')).toMatch(/^5:45\D+7:15/);
  });
});

describe('gapClockTimes', () => {
  it('gives city clock times', () => {
    expect(gapClockTimes(gap(), 'America/Chicago')).toEqual({
      startClock: '05:45',
      endClock: '07:15',
    });
  });
  it('rounds the start up and the end down so the slot stays inside the gap', () => {
    const odd = gap({ startsAt: '2026-11-27T11:45:20.000Z', endsAt: '2026-11-27T13:14:50.000Z' });
    expect(gapClockTimes(odd, 'America/Chicago')).toEqual({
      startClock: '05:46',
      endClock: '07:14',
    });
  });
});

describe('gapKey', () => {
  it('differs by route, kind, start and slot', () => {
    const keys = [
      gapKey(gap()),
      gapKey(gap({ routeId: 'r2' })),
      gapKey(gap({ kind: 'short' })),
      gapKey(gap({ startsAt: '2026-11-27T11:50:00.000Z' })),
      gapKey(gap({ slotId: 's1' })),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});
