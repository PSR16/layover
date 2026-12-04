import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { createRouteSelection } from '../src/lib/route-selection.ts';

describe('route selection (spec 7 R12)', () => {
  it('starts empty and selects the first listed route on reconcile', () => {
    const selection = createRouteSelection();
    expect(selection.get()).toBeNull();
    selection.reconcile(['a', 'b']);
    expect(selection.get()).toBe('a');
  });
  it('keeps a selection that is still listed and moves on when it is removed', () => {
    const selection = createRouteSelection();
    selection.select('b');
    selection.reconcile(['a', 'b']);
    expect(selection.get()).toBe('b');
    selection.reconcile(['c', 'a']);
    expect(selection.get()).toBe('c');
    selection.reconcile([]);
    expect(selection.get()).toBeNull();
  });
  it('tells subscribers only about changes, and stops after unsubscribe', () => {
    const selection = createRouteSelection();
    const seen: (string | null)[] = [];
    const stop = selection.subscribe((id) => seen.push(id));
    selection.select('a');
    selection.select('a');
    selection.reconcile(['a']);
    selection.reconcile(['b']);
    stop();
    selection.select('c');
    expect(seen).toEqual(['a', 'b']);
  });
});

type Step = { kind: 'select'; id: string } | { kind: 'reconcile'; list: string[] };

function replay(steps: Step[]): void {
  const selection = createRouteSelection();
  for (const entry of steps) {
    if (entry.kind === 'select') {
      selection.select(entry.id);
      continue;
    }
    const before = selection.get();
    selection.reconcile(entry.list);
    const kept = before !== null && entry.list.includes(before);
    expect(selection.get()).toBe(kept ? before : (entry.list[0] ?? null));
  }
}

describe('Property 5: selection stays valid', () => {
  it('after reconcile the selection is listed, or null for an empty list', () => {
    // **Validates: Requirements 12**
    const ids = fastCheck.array(fastCheck.constantFrom('a', 'b', 'c', 'd'), { maxLength: 4 });
    const step = fastCheck.oneof(
      fastCheck.record({
        kind: fastCheck.constant('select' as const),
        id: fastCheck.constantFrom('a', 'b', 'z'),
      }),
      fastCheck.record({ kind: fastCheck.constant('reconcile' as const), list: ids }),
    );
    expect(() =>
      fastCheck.assert(fastCheck.property(fastCheck.array(step, { maxLength: 12 }), replay), {
        numRuns: 200,
      }),
    ).not.toThrow();
  });
});

describe('reconcile with a preferred route', () => {
  it('starts on the preferred route when it is listed', () => {
    const selection = createRouteSelection();
    selection.reconcile(['a', 'b', 'c'], 'b');
    expect(selection.get()).toBe('b');
  });
  it('ignores a preferred route that is not listed', () => {
    const selection = createRouteSelection();
    selection.reconcile(['a', 'b'], 'z');
    expect(selection.get()).toBe('a');
  });
  it('keeps a valid selection over the preferred route', () => {
    const selection = createRouteSelection();
    selection.select('c');
    selection.reconcile(['a', 'b', 'c'], 'b');
    expect(selection.get()).toBe('c');
  });
  it('replaces a stale selection with the preferred route', () => {
    const selection = createRouteSelection();
    selection.select('gone');
    selection.reconcile(['a', 'b'], 'b');
    expect(selection.get()).toBe('b');
  });
  it('never selects an unlisted route, whatever is preferred (Property 5)', () => {
    // **Validates: Requirements 12**
    const ids = fastCheck.array(fastCheck.constantFrom('a', 'b', 'c'), { maxLength: 3 });
    const check = fastCheck.property(
      ids,
      fastCheck.constantFrom('a', 'b', 'z', null),
      (list, preferred) => {
        const selection = createRouteSelection();
        selection.reconcile(list, preferred);
        const value = selection.get();
        return value === null ? list.length === 0 : list.includes(value);
      },
    );
    expect(() => fastCheck.assert(check, { numRuns: 100 })).not.toThrow();
  });
});
