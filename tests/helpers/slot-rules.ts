import { COORDINATOR_LIMITS } from '../../src/config/coordinator.ts';
import type { Route, Slot } from '../../src/lib/patrol-types.ts';
import type { SlotRuleContext } from '../../src/lib/slot-rules.ts';

export const TIME_ZONE = 'America/Chicago';
export const NOW = new Date('2026-10-21T08:00:00.000Z');
export const ROUTE: Route = {
  id: 'lakefront-south',
  name: 'Lakefront south',
  placeIds: [],
  source: 'sample',
};

export function makeContext(overrides: Partial<SlotRuleContext> = {}): SlotRuleContext {
  return {
    route: ROUTE,
    slots: [],
    now: NOW,
    limits: COORDINATOR_LIMITS,
    nightOf: '2026-10-20',
    localDate: '2026-10-21',
    timeZone: TIME_ZONE,
    isTonight: true,
    id: 'slot-1',
    createdBy: 'person-1',
    ...overrides,
  };
}

export function makeSlot(overrides: Partial<Slot> = {}): Slot {
  return {
    id: 'slot-1',
    routeId: ROUTE.id,
    nightOf: '2026-10-20',
    startsAt: '2026-10-21T10:45:00.000Z',
    endsAt: '2026-10-21T12:15:00.000Z',
    needed: 2,
    kind: 'regular',
    source: 'coordinator',
    createdBy: 'person-1',
    updatedAt: '2026-10-20T20:00:00.000Z',
    ...overrides,
  };
}
