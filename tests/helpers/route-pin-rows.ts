import type { Route } from '../../src/lib/patrol-types.ts';
import type { RouteRow, SlotLine } from '../../src/lib/route-rows.ts';
import type { RiskLevel } from '../../src/lib/types.ts';

export const line = (overrides: Partial<SlotLine> = {}): SlotLine => ({
  id: 'slot',
  routeName: 'Route',
  mine: false,
  holdText: null,
  isSample: true,
  windowText: '5:00 to 6:30',
  filledText: '0 of 2 filled',
  surge: false,
  state: 'open',
  ...overrides,
});

export const route = (id = 'r1', extra: Partial<Route> = {}): Route => ({
  id,
  name: `Route ${id}`,
  placeIds: ['p'],
  source: 'sample',
  ...extra,
});

export function rowOf(
  level: RiskLevel | null,
  slotLines: SlotLine[] = [],
  routeValue: Route = route(),
): RouteRow {
  return {
    route: routeValue,
    level,
    reasons: [],
    allReasons: [],
    missing: [],
    slotLines,
    statusText: null,
    isSample: true,
  };
}
