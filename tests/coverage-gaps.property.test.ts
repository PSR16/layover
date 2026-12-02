import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { applyClaim } from '../src/lib/claim-rules.ts';
import { computeGaps, orderGaps, type Gap } from '../src/lib/coverage-gaps.ts';
import type { Claim, Slot } from '../src/lib/patrol-types.ts';
import { minuteAt, gapClaim, gapSlot, makeRoute, shuffleBy, WINDOW } from './helpers/gaps.ts';
const routes = [makeRoute('a'), makeRoute('b')];
interface Scenario {
  slots: Slot[];
  claims: Claim[];
  now: Date;
}
function buildSlot(parts: {
  route: string;
  from: number;
  length: number;
  needed: number;
  cancelled: boolean;
}): Slot {
  const extra = parts.cancelled ? { cancelledAt: minuteAt(-90) } : {};
  const range: [number, number] = [parts.from, parts.from + parts.length];
  return gapSlot('', parts.route, range, { needed: parts.needed, ...extra });
}
const slotArb = fastCheck
  .record({
    route: fastCheck.constantFrom('a', 'b'),
    from: fastCheck.integer({ min: -60, max: 160 }),
    length: fastCheck.integer({ min: 5, max: 90 }),
    needed: fastCheck.integer({ min: 1, max: 3 }),
    cancelled: fastCheck.boolean(),
  })
  .map(buildSlot);
const holdArb = fastCheck.record({
  slot: fastCheck.nat(5),
  person: fastCheck.constantFrom('p1', 'p2', 'p3'),
});
function buildScenario(parts: {
  slots: Slot[];
  holds: { slot: number; person: string }[];
  nowMinutes: number;
}): Scenario {
  const slots = parts.slots.map((slot, index) => ({ ...slot, id: `s${index}` }));
  const claims: Claim[] = [];
  for (const hold of parts.holds) {
    const slot = slots[hold.slot % Math.max(slots.length, 1)];
    const seen = claims.some((held) => held.slotId === slot?.id && held.personId === hold.person);
    if (slot && !seen) claims.push(gapClaim(slot.id, hold.person));
  }
  return { slots, claims, now: new Date(minuteAt(parts.nowMinutes)) };
}
const scenarioArb = fastCheck
  .record({
    slots: fastCheck.array(slotArb, { maxLength: 6 }),
    holds: fastCheck.array(holdArb, { maxLength: 8 }),
    nowMinutes: fastCheck.integer({ min: -40, max: 140 }),
  })
  .map(buildScenario);
const runs = { numRuns: 200 };
const input = (scenario: Scenario) => ({ routes, window: WINDOW, ...scenario });
const span = (gap: Gap): [number, number] => [Date.parse(gap.startsAt), Date.parse(gap.endsAt)];
const uncovered = (gaps: Gap[], routeId: string) =>
  gaps.filter((gap) => gap.routeId === routeId && gap.kind !== 'short').map(span);
function claimedSpans(scenario: Scenario, routeId: string): [number, number][] {
  return scenario.slots
    .filter((slot) => slot.routeId === routeId && !slot.cancelledAt)
    .filter((slot) => scenario.claims.some((claim) => claim.slotId === slot.id))
    .map((slot) => [Date.parse(slot.startsAt), Date.parse(slot.endsAt)]);
}
function expectWellFormed(list: [number, number][], claimed: [number, number][]): void {
  let previousEnd = Date.parse(WINDOW.startsAt);
  for (const [start, end] of list) {
    expect(start).toBeLessThan(end);
    expect(start).toBeGreaterThanOrEqual(previousEnd);
    expect(end).toBeLessThanOrEqual(Date.parse(WINDOW.endsAt));
    previousEnd = end;
    expect(claimed.some(([from, until]) => start < until && from < end)).toBe(false);
  }
}
// Feature: 04-coordinator-tools, Property 1: Gap intervals are well formed
describe('gap intervals', () => {
  it('are sorted, disjoint, inside the window and clear of claimed time', () => {
    fastCheck.assert(
      fastCheck.property(scenarioArb, (scenario) => {
        const gaps = computeGaps(input(scenario));
        for (const route of routes) {
          expectWellFormed(uncovered(gaps, route.id), claimedSpans(scenario, route.id));
        }
      }),
      runs,
    );
  });
});
function withCancelledSlot(scenario: Scenario, extra: Slot): Scenario {
  const cancelled = { ...extra, id: 'extra', cancelledAt: minuteAt(-90) };
  return {
    ...scenario,
    slots: [...scenario.slots, cancelled],
    claims: [...scenario.claims, gapClaim('extra', 'p1')],
  };
}
const entries = [
  { route: routes[0], level: 'low' as const },
  { route: routes[1], level: 'high' as const },
];
function orderedGaps(scenario: Scenario, keys: number[]): Gap[] {
  const shuffled = {
    ...scenario,
    slots: shuffleBy(scenario.slots, keys),
    claims: shuffleBy(scenario.claims, keys),
  };
  const gaps = computeGaps({ ...input(shuffled), routes: shuffleBy(routes, keys) });
  return orderGaps(gaps, shuffleBy(entries, keys));
}
// Feature: 04-coordinator-tools, Property 2: Gaps ignore cancelled slots, past time and input order
describe('gap inputs', () => {
  it('ignore an added cancelled slot', () => {
    fastCheck.assert(
      fastCheck.property(scenarioArb, slotArb, (scenario, extra) => {
        const after = computeGaps(input(withCancelledSlot(scenario, extra)));
        expect(after).toEqual(computeGaps(input(scenario)));
      }),
      runs,
    );
  });
  it('start no earlier than now', () => {
    fastCheck.assert(
      fastCheck.property(scenarioArb, (scenario) => {
        for (const gap of computeGaps(input(scenario))) {
          expect(Date.parse(gap.startsAt)).toBeGreaterThanOrEqual(scenario.now.getTime());
        }
      }),
      runs,
    );
  });
  it('give the same ordered gaps in any list order', () => {
    const keysArb = fastCheck.array(fastCheck.double({ min: 0, max: 1, noNaN: true }), {
      minLength: 1,
      maxLength: 8,
    });
    fastCheck.assert(
      fastCheck.property(scenarioArb, keysArb, (scenario, keys) => {
        expect(orderedGaps(scenario, keys)).toEqual(orderedGaps(scenario, [0]));
      }),
      runs,
    );
  });
});
function isInside(gap: Gap, outer: Gap): boolean {
  const [start, end] = span(gap);
  const [outerStart, outerEnd] = span(outer);
  const same = outer.kind === gap.kind && outer.routeId === gap.routeId;
  return same && outerStart <= start && end <= outerEnd;
}
function expectNoNewGap(before: Gap[], after: Gap[]): void {
  for (const gap of after.filter((item) => item.kind !== 'short')) {
    expect(before.some((outer) => isInside(gap, outer))).toBe(true);
  }
  for (const gap of after.filter((item) => item.kind === 'short')) {
    const old = before.find((item) => item.kind === 'short' && item.slotId === gap.slotId);
    if (old) expect(gap.stillNeeded).toBeLessThanOrEqual(old.stillNeeded as number);
  }
}
function claimExtra(scenario: Scenario, pick: number): Claim[] | undefined {
  const open = scenario.slots.filter((slot) => !slot.cancelledAt);
  const slot = open[pick % Math.max(open.length, 1)];
  if (!slot) return undefined;
  const slotsById = new Map(scenario.slots.map((item) => [item.id, item]));
  const person = { id: 'newcomer', displayName: 'New', trained: false };
  const outcome = applyClaim(scenario.claims, slot, person, { now: scenario.now, slotsById });
  return outcome.result.status === 'claimed' ? outcome.claims : undefined;
}
// Feature: 04-coordinator-tools, Property 3: More claims never create a gap
describe('an accepted extra claim', () => {
  it('never adds uncovered time and never raises a short count', () => {
    fastCheck.assert(
      fastCheck.property(scenarioArb, fastCheck.nat(5), (scenario, pick) => {
        const claims = claimExtra(scenario, pick);
        if (!claims) return;
        const before = computeGaps(input(scenario));
        expectNoNewGap(before, computeGaps(input({ ...scenario, claims })));
      }),
      runs,
    );
  });
});
