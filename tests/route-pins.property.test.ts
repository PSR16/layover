import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { buildPinSpecs, pinLabel, pinPoint } from '../src/lib/route-pins.ts';
import type { SlotLine } from '../src/lib/route-rows.ts';
import { line, route, rowOf } from './helpers/route-pin-rows.ts';

const level = fastCheck.constantFrom('low', 'elevated', 'high', null);
const ratedLevel = fastCheck.constantFrom('low', 'elevated', 'high');
const slotLine = fastCheck
  .record({
    mine: fastCheck.boolean(),
    state: fastCheck.constantFrom('open', 'full', 'ended', 'cancelled'),
    held: fastCheck.boolean(),
  })
  .map(({ mine, state, held }) => line({ mine, state, holdText: held ? 'Overlaps' : null }));
const lines = fastCheck.array(slotLine, { maxLength: 6 });
const goodPoint = fastCheck.tuple(
  fastCheck.double({ min: -90, max: 90, noNaN: true }),
  fastCheck.double({ min: -180, max: 180, noNaN: true }),
);
const anyNumber = fastCheck.oneof(fastCheck.double(), fastCheck.constant(500));
const loosePath = fastCheck.array(fastCheck.tuple(anyNumber, anyNumber), { maxLength: 4 });
const isGood = (value: number, limit: number) => Number.isFinite(value) && Math.abs(value) <= limit;
const isGoodPair = ([latitude, longitude]: [number, number]) =>
  isGood(latitude, 90) && isGood(longitude, 180);

function checkPinPoint(path: [number, number][], latitude: number, longitude: number): void {
  const centre = { latitude, longitude };
  const point = pinPoint(route('a', { path }), centre);
  if (path.length >= 2 && path.every(isGoodPair)) {
    expect(point).toEqual({ latitude: path[0][0], longitude: path[0][1] });
  } else if (isGoodPair([latitude, longitude])) {
    expect(point).toEqual(centre);
  } else {
    expect(point).toBeNull();
  }
}

const countsAsOpen = (entry: SlotLine) =>
  entry.state === 'open' && !entry.mine && entry.holdText === null;

function checkLabel(value: 'low' | 'elevated' | 'high', slotLines: SlotLine[]): void {
  const text = pinLabel(rowOf(value, slotLines)) as string;
  expect(text.match(/Low|Elevated|High/g) ?? []).toHaveLength(1);
  const opens = slotLines.filter(countsAsOpen).length;
  const claimed = slotLines.some((entry) => entry.mine);
  expect(text.match(/\d+/g) ?? []).toEqual(opens > 0 && !claimed ? [String(opens)] : []);
  if (claimed) expect(text.endsWith('Claimed')).toBe(true);
}

interface PinItem {
  level: 'low' | 'elevated' | 'high' | null;
  hasPoint: boolean;
  point: [number, number];
}

function checkPins(items: PinItem[]): void {
  const rows = items.map((item, index) => {
    const extra = item.hasPoint ? { path: [item.point, item.point] } : {};
    return rowOf(item.level, [], route(`r${index}`, extra));
  });
  const expected = items.flatMap((item, index) =>
    item.level !== null && item.hasPoint ? [`r${index}`] : [],
  );
  expect(buildPinSpecs(rows, () => null).map((entry) => entry.routeId)).toEqual(expected);
}

describe('Property 2: pin point is finite and in range, or absent', () => {
  it('returns the first clean path point, else a usable centre, else null', () => {
    // **Validates: Requirements 6**
    expect(() =>
      fastCheck.assert(fastCheck.property(loosePath, anyNumber, anyNumber, checkPinPoint), {
        numRuns: 200,
      }),
    ).not.toThrow();
  });
});

describe('Property 3: pin label shape', () => {
  it('has one level word and its only digits are the open count', () => {
    // **Validates: Requirements 9**
    expect(() =>
      fastCheck.assert(fastCheck.property(ratedLevel, lines, checkLabel), { numRuns: 200 }),
    ).not.toThrow();
  });
});

describe('Property 4: one pin per eligible route, in row order', () => {
  it('pins exactly the rated rows that have a point', () => {
    // **Validates: Requirements 6, 9**
    const item = fastCheck.record({ level, hasPoint: fastCheck.boolean(), point: goodPoint });
    expect(() =>
      fastCheck.assert(fastCheck.property(fastCheck.array(item, { maxLength: 8 }), checkPins), {
        numRuns: 200,
      }),
    ).not.toThrow();
  });
});
