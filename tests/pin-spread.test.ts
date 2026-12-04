import fastCheck from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PIN_GAP, spreadPins, type PinBox } from '../src/lib/pin-spread.ts';

const box = (id: string, x: number, y: number, width = 130): PinBox => ({
  id,
  x,
  y,
  width,
  height: 44,
});

describe('spreadPins', () => {
  it('leaves pins that are far apart where they are', () => {
    const shifts = spreadPins([box('a', 0, 0), box('b', 400, 0), box('c', 0, 200)]);
    expect([...shifts.values()]).toEqual([0, 0, 0]);
  });
  it('pushes the lower of two overlapping pins down by one label and a gap', () => {
    const shifts = spreadPins([box('a', 100, 100), box('b', 110, 110)]);
    expect(shifts.get('a')).toBe(0);
    expect(shifts.get('b')).toBe(100 + 44 + PIN_GAP - 110);
  });
  it('never moves the anchor pin', () => {
    const shifts = spreadPins([box('a', 100, 100), box('b', 110, 110)], 'b');
    expect(shifts.get('b')).toBe(0);
    expect(shifts.get('a')).toBe(110 + 44 + PIN_GAP - 100);
  });
  it('stacks three pins on one point', () => {
    const shifts = spreadPins([box('a', 5, 5), box('b', 5, 5), box('c', 5, 5)]);
    expect([...shifts.values()].sort((one, two) => one - two)).toEqual([0, 52, 104]);
  });
});

describe('spreadPins properties', () => {
  const pinArbitrary = fastCheck.record({
    x: fastCheck.integer({ min: 0, max: 300 }),
    y: fastCheck.integer({ min: 0, max: 300 }),
    width: fastCheck.integer({ min: 60, max: 160 }),
  });
  const listArbitrary = fastCheck.array(pinArbitrary, { minLength: 0, maxLength: 8 });
  const toBoxes = (list: { x: number; y: number; width: number }[]) =>
    list.map((pin, index) => ({ ...pin, id: `p${index}`, height: 44 }));

  it('after spreading, no two pins overlap', () => {
    fastCheck.assert(
      fastCheck.property(listArbitrary, (list) => {
        const boxes = toBoxes(list);
        const shifts = spreadPins(boxes);
        for (const first of boxes) {
          for (const second of boxes) {
            if (first.id >= second.id) continue;
            const apartAcross =
              Math.abs(first.x - second.x) >= (first.width + second.width) / 2 + PIN_GAP;
            const apartDown =
              Math.abs(
                first.y + (shifts.get(first.id) ?? 0) - second.y - (shifts.get(second.id) ?? 0),
              ) >=
              44 + PIN_GAP;
            expect(apartAcross || apartDown).toBe(true);
          }
        }
      }),
    );
  });
  it('gives every pin an entry, never moves a pin up, and keeps the anchor in place', () => {
    fastCheck.assert(
      fastCheck.property(listArbitrary, fastCheck.nat(7), (list, anchorIndex) => {
        const boxes = toBoxes(list);
        const anchor = boxes[anchorIndex]?.id ?? null;
        const shifts = spreadPins(boxes, anchor);
        expect(shifts.size).toBe(boxes.length);
        for (const [id, shift] of shifts) {
          expect(shift).toBeGreaterThanOrEqual(0);
          if (id === anchor) expect(shift).toBe(0);
        }
      }),
    );
  });
});
