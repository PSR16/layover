import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { COORDINATOR_LIMITS } from '../src/config/coordinator.ts';
import type { Slot } from '../src/lib/patrol-types.ts';
import { validateSlot } from '../src/lib/patrol-validate.ts';
import { instantToClock } from '../src/lib/slot-clock.ts';
import {
  applyCancel,
  applyEdit,
  applyRestore,
  clockToInstant,
  validateNewSlot,
} from '../src/lib/slot-rules.ts';
import { NOW, ROUTE, TIME_ZONE, makeContext, makeSlot } from './helpers/slot-rules.ts';

const clockArbitrary = fastCheck
  .tuple(fastCheck.integer({ min: 0, max: 23 }), fastCheck.integer({ min: 0, max: 59 }))
  .map(([hour, minute]) => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
const draftArbitrary = fastCheck.record({
  routeId: fastCheck.constant(ROUTE.id),
  startClock: clockArbitrary,
  endClock: clockArbitrary,
  needed: fastCheck.integer({ min: -5, max: 30 }),
  kind: fastCheck.constantFrom('regular' as const, 'surge' as const),
});
const minutesOf = (clock: string): number =>
  Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));

// Feature: 04-coordinator-tools, Property 8: accepted slots are valid, others refused.
// **Validates: Requirements 16**
describe('Property 8: accepted slots are valid', () => {
  it('accepts exactly the drafts inside the limits, and accepted slots pass the slot validator', () => {
    fastCheck.assert(
      fastCheck.property(draftArbitrary, (draft) => {
        const minutes = minutesOf(draft.endClock) - minutesOf(draft.startClock);
        const inLimits =
          minutes >= COORDINATOR_LIMITS.minMinutes &&
          minutes <= COORDINATOR_LIMITS.maxMinutes &&
          draft.needed >= 1 &&
          draft.needed <= 20 &&
          minutesOf(draft.endClock) > minutesOf(draft.startClock) &&
          Date.parse(clockToInstant('2026-10-21', draft.endClock, TIME_ZONE) ?? '') > NOW.getTime();
        const result = validateNewSlot(draft, makeContext());
        expect(result.status === 'ok').toBe(inLimits);
        if (result.status === 'ok') {
          expect(validateSlot(result.slot, new Set([ROUTE.id]))).toEqual([]);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('formats a local clock time back to the same clock time (no clock change on the day)', () => {
    fastCheck.assert(
      fastCheck.property(clockArbitrary, (clock) => {
        const instant = clockToInstant('2026-10-21', clock, TIME_ZONE);
        expect(instantToClock(instant ?? '', TIME_ZONE)).toBe(clock);
      }),
      { numRuns: 200 },
    );
  });
});

function withoutStamps(slot: Slot): Omit<Slot, 'cancelledAt' | 'updatedAt'> {
  const copy: Slot = { ...slot };
  delete copy.cancelledAt;
  delete copy.updatedAt;
  return copy;
}

// Feature: 04-coordinator-tools, Property 6: cancel then restore returns the slot.
// **Validates: Requirements 19, 21**
describe('Property 6: cancel then restore', () => {
  const slotArbitrary = fastCheck
    .record({ needed: fastCheck.integer({ min: 1, max: 20 }), withCancel: fastCheck.boolean() })
    .map(({ needed, withCancel }) =>
      makeSlot({ needed, ...(withCancel ? { cancelledAt: NOW.toISOString() } : {}) }),
    );

  it('gives the same slot apart from updatedAt, and never changes its input', () => {
    fastCheck.assert(
      fastCheck.property(slotArbitrary, (slot) => {
        const snapshot = JSON.stringify(slot);
        const cancelled = applyCancel(slot, NOW);
        if (cancelled.status !== 'ok') throw new Error('expected ok');
        const restored = applyRestore(cancelled.slot, NOW);
        if (restored.status !== 'ok') throw new Error('expected ok');
        const original = withoutStamps(slot);
        const result = withoutStamps(restored.slot);
        const after = restored.slot.cancelledAt;
        expect(after).toBeUndefined();
        expect(result).toEqual(original);
        expect(JSON.stringify(slot)).toBe(snapshot);
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: 04-coordinator-tools, Property 7: edits respect claims.
// **Validates: Requirements 18**
describe('Property 7: edits respect claims', () => {
  const changeArbitrary = fastCheck.record(
    {
      needed: fastCheck.integer({ min: -2, max: 25 }),
      startClock: clockArbitrary,
      endClock: clockArbitrary,
    },
    { requiredKeys: [] },
  );

  it('never leaves needed below the claim count or moves a claimed window', () => {
    fastCheck.assert(
      fastCheck.property(
        changeArbitrary,
        fastCheck.integer({ min: 0, max: 20 }),
        (change, claimCount) => {
          const slot = makeSlot({ needed: 20 });
          const context = {
            claimCount,
            now: NOW,
            limits: COORDINATOR_LIMITS,
            timeZone: TIME_ZONE,
            localDate: '2026-10-21',
          };
          const result = applyEdit(slot, change, context);
          if (result.status !== 'ok') return;
          expect(result.slot.needed).toBeGreaterThanOrEqual(claimCount);
          if (claimCount > 0) {
            expect(result.slot.startsAt).toBe(slot.startsAt);
            expect(result.slot.endsAt).toBe(slot.endsAt);
          }
        },
      ),
      { numRuns: 400 },
    );
  });
});
