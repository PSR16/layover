/**
 * The ordered gap rows of the organization view (spec 4 R13, R14): each gap with its route name,
 * level word, window text and sentence. Levels come from `routeLevel`, order from `orderGaps`.
 * Pure logic, no DOM, network or storage.
 */
import { computeGaps, orderGaps, type Gap } from './coverage-gaps.ts';
import { gapKey, gapSentence, gapWindowText } from './gap-display.ts';
import type { Claim, Route, Slot } from './patrol-types.ts';
import type { RankedCandidate } from './place-ranking.ts';
import { routeLevel, type RouteEntry } from './route-risk.ts';
import type { RiskLevel } from './types.ts';

export interface GapRowModel {
  key: string;
  gap: Gap;
  routeName: string;
  /** Null when the route has no scored place. The row then shows no level word. */
  level: RiskLevel | null;
  windowText: string;
  sentence: string;
  /** Only a gap with no slot offers "Add slot". */
  canAdd: boolean;
}

export interface GapRowsInput {
  routes: readonly Route[];
  slots: readonly Slot[];
  claims: readonly Claim[];
  ranked: RankedCandidate[];
  window: { startsAt: string; endsAt: string };
  now: Date;
  timeZone: string;
}

export function routeEntries(routes: readonly Route[], ranked: RankedCandidate[]): RouteEntry[] {
  return routes.map((route) => ({ route, level: routeLevel(route, ranked).level }));
}

export function buildGapRows(input: GapRowsInput): GapRowModel[] {
  const { routes, timeZone } = input;
  const entries = routeEntries(routes, input.ranked);
  const byId = new Map(entries.map((entry) => [entry.route.id, entry]));
  const gaps = computeGaps({ ...input, routes });
  return orderGaps(gaps, entries).map((gap) => ({
    key: gapKey(gap),
    gap,
    routeName: byId.get(gap.routeId)?.route.name ?? gap.routeId,
    level: byId.get(gap.routeId)?.level ?? null,
    windowText: gapWindowText(gap, timeZone),
    sentence: gapSentence(gap),
    canAdd: gap.kind === 'no-slot',
  }));
}
