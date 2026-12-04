import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { firstClaimableId, firstClaimableRouteId } from '../src/views/routes-slots.ts';
import { line, route, rowOf } from './helpers/route-pin-rows.ts';

describe('firstClaimableId with a preferred route (spec 7 R22)', () => {
  const rows = [
    rowOf('high', [line({ id: 'a1' })], route('a')),
    rowOf('low', [line({ id: 'b1', state: 'full' }), line({ id: 'b2' })], route('b')),
    rowOf('low', [], route('c')),
  ];
  it('prefers the given route, else list order, and ignores an unknown route', () => {
    expect(firstClaimableId(rows)).toBe('a1');
    expect(firstClaimableId(rows, 'b')).toBe('b2');
    expect(firstClaimableId(rows, 'c')).toBe('a1');
    expect(firstClaimableId(rows, 'zzz')).toBe('a1');
    expect(firstClaimableId(rows, null)).toBe('a1');
  });
  it('is null when nothing is claimable', () => {
    expect(firstClaimableId([rowOf('low', [line({ mine: true })])], 'r1')).toBeNull();
  });
});

describe('firstClaimableRouteId (spec 7 R22)', () => {
  it('skips routes with nothing to claim and is null when no route has a slot', () => {
    const rows = [
      rowOf('high', [line({ id: 'a1', mine: true })], route('a')),
      rowOf('low', [line({ id: 'b1', state: 'full' })], route('b')),
      rowOf('low', [line({ id: 'c1' })], route('c')),
    ];
    expect(firstClaimableRouteId(rows)).toBe('c');
    expect(firstClaimableRouteId(rows.slice(0, 2))).toBeNull();
    expect(firstClaimableRouteId([])).toBeNull();
  });
});
function rowsFrom(items: boolean[][]) {
  return items.map((open, row) => {
    const lines = open.map((isOpen, index) =>
      line({ id: `${row}-${index}`, state: isOpen ? 'open' : 'full' }),
    );
    return rowOf('low', lines, route(`r${row}`));
  });
}

function claimableIds(items: boolean[][], rowIndex: number): string[] {
  return items[rowIndex].flatMap((isOpen, index) => (isOpen ? [`${rowIndex}-${index}`] : []));
}

function checkPrimary(items: boolean[][], pick: number): void {
  const all = items.flatMap((entry, rowIndex) => claimableIds(items, rowIndex));
  const preferred = pick < items.length ? pick : null;
  const result = firstClaimableId(
    rowsFrom(items),
    preferred === null ? undefined : `r${preferred}`,
  );
  const own = preferred === null ? [] : claimableIds(items, preferred);
  expect(result).toBe(own[0] ?? all[0] ?? null);
}

describe('Property 6: one primary slot', () => {
  it('is the preferred route first claimable, else the first claimable in list order', () => {
    // **Validates: Requirements 22**
    const items = fastCheck.array(fastCheck.array(fastCheck.boolean(), { maxLength: 3 }), {
      maxLength: 5,
    });
    expect(() =>
      fastCheck.assert(fastCheck.property(items, fastCheck.nat(6), checkPrimary), { numRuns: 200 }),
    ).not.toThrow();
  });
});
