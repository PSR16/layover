import { describe, it, expect } from 'vitest';
import { createSampleSlotSource } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { computeGaps, orderGaps } from '../src/lib/coverage-gaps.ts';
import { slotWindow } from '../src/lib/slot-windows.ts';
import { minuteAt, gapClaim, gapSlot, makeRoute, WINDOW } from './helpers/gaps.ts';
const route = makeRoute('a');
const base = { routes: [route], window: WINDOW, now: new Date(minuteAt(-30)) };
const summary = (gaps: ReturnType<typeof computeGaps>) =>
  gaps.map((gap) => [gap.kind, gap.startsAt, gap.endsAt, gap.stillNeeded]);
describe('computeGaps', () => {
  it('reports the whole window as no-slot when a route has no slot', () => {
    const gaps = computeGaps({ ...base, slots: [], claims: [] });
    expect(summary(gaps)).toEqual([['no-slot', minuteAt(0), minuteAt(120), undefined]]);
  });
  it('splits uncovered time at slot edges into no-slot and no-volunteer', () => {
    const slots = [gapSlot('s1', 'a', [30, 60])];
    const gaps = computeGaps({ ...base, slots, claims: [] });
    expect(summary(gaps)).toEqual([
      ['no-slot', minuteAt(0), minuteAt(30), undefined],
      ['no-volunteer', minuteAt(30), minuteAt(60), undefined],
      ['no-slot', minuteAt(60), minuteAt(120), undefined],
    ]);
  });
  it('treats claimed time as covered and reports a short slot with the number needed', () => {
    const slots = [gapSlot('s1', 'a', [0, 120], { needed: 3 })];
    const claims = [gapClaim('s1', 'p1')];
    const gaps = computeGaps({ ...base, slots, claims });
    expect(summary(gaps)).toEqual([['short', minuteAt(0), minuteAt(120), 2]]);
    expect(gaps[0].slotId).toBe('s1');
  });
  it('reports no gap for a full slot that covers the window', () => {
    const slots = [gapSlot('s1', 'a', [0, 120])];
    const claims = [gapClaim('s1', 'p1'), gapClaim('s1', 'p2')];
    expect(computeGaps({ ...base, slots, claims })).toEqual([]);
  });
  it('ignores a cancelled slot, even one that holds claims', () => {
    const slots = [gapSlot('s1', 'a', [0, 120], { cancelledAt: minuteAt(-20) })];
    const gaps = computeGaps({ ...base, slots, claims: [gapClaim('s1', 'p1')] });
    expect(summary(gaps)).toEqual([['no-slot', minuteAt(0), minuteAt(120), undefined]]);
  });
  it('clips to now when a slot straddles the current time', () => {
    const slots = [gapSlot('s1', 'a', [0, 60], { needed: 2 }), gapSlot('s2', 'a', [60, 120])];
    const claims = [gapClaim('s1', 'p1')];
    const gaps = computeGaps({ ...base, slots, claims, now: new Date(minuteAt(30)) });
    expect(summary(gaps)).toEqual([
      ['no-volunteer', minuteAt(60), minuteAt(120), undefined],
      ['short', minuteAt(30), minuteAt(60), 1],
    ]);
  });
  it('returns nothing once the patrol window has ended', () => {
    const gaps = computeGaps({ ...base, slots: [], claims: [], now: new Date(minuteAt(120)) });
    expect(gaps).toEqual([]);
  });
  it('does not report an ended short slot', () => {
    const slots = [gapSlot('s1', 'a', [-60, 0])];
    const claims = [gapClaim('s1', 'p1')];
    const gaps = computeGaps({ ...base, slots, claims, now: new Date(minuteAt(10)) });
    expect(gaps.some((gap) => gap.kind === 'short')).toBe(false);
  });
  it('keeps routes apart', () => {
    const routes = [route, makeRoute('b')];
    const slots = [gapSlot('s1', 'a', [0, 120])];
    const claims = [gapClaim('s1', 'p1'), gapClaim('s1', 'p2')];
    const gaps = computeGaps({ ...base, routes, slots, claims });
    expect(gaps.map((gap) => gap.routeId)).toEqual(['b']);
  });
});
describe('orderGaps', () => {
  const entries = [
    { route: makeRoute('a'), level: 'low' as const },
    { route: makeRoute('b'), level: 'high' as const },
    { route: makeRoute('c'), level: null },
  ];
  const gap = (routeId: string, from: number) => ({
    routeId,
    kind: 'no-slot' as const,
    startsAt: minuteAt(from),
    endsAt: minuteAt(from + 10),
  });
  it('orders by level, then start, then route ID, with not rated last', () => {
    const ordered = orderGaps([gap('c', 0), gap('a', 20), gap('a', 5), gap('b', 50)], entries);
    expect(
      ordered.map((item) => `${item.routeId}${item.startsAt === minuteAt(5) ? '5' : ''}`),
    ).toEqual(['b', 'a5', 'a', 'c']);
  });
  it('does not change the input list', () => {
    const input = [gap('c', 0), gap('b', 0)];
    orderGaps(input, entries);
    expect(input.map((item) => item.routeId)).toEqual(['c', 'b']);
  });
});
describe('with the real sample slots', () => {
  const now = new Date('2026-10-20T15:00:00Z');
  const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
  async function sampleInput() {
    const { slots } = await createSampleSlotSource(() => now).load('2026-10-20');
    const window = slotWindow('2026-10-20', location, { minutesBefore: 90, minutesAfter: 30 });
    return { routes: SAMPLE_ROUTES, slots, window, now };
  }
  it('shows real gaps without any demo claims', async () => {
    const gaps = computeGaps({ ...(await sampleInput()), claims: [] });
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((gap) => gap.kind !== 'short')).toBe(true);
  });
  it('shows short slots once the sample claims are added', async () => {
    const claims = sampleClaimsFor('2026-10-20');
    const gaps = computeGaps({ ...(await sampleInput()), claims });
    expect(gaps.some((gap) => gap.kind === 'short')).toBe(true);
  });
});
