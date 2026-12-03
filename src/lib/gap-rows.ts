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

/**
 * A gap shorter than this is a leftover of seconds between a slot on a whole minute and a
 * sunrise window that is not. It is not worth a row (assumption).
 */
const MIN_GAP_MS = 60_000;

function isWorthShowing(gap: Gap): boolean {
  if (gap.kind === 'short') return true;
  return Date.parse(gap.endsAt) - Date.parse(gap.startsAt) >= MIN_GAP_MS;
}

export function routeEntries(routes: readonly Route[], ranked: RankedCandidate[]): RouteEntry[] {
  return routes.map((route) => ({ route, level: routeLevel(route, ranked).level }));
}

export function buildGapRows(input: GapRowsInput): GapRowModel[] {
  const { routes, timeZone } = input;
  const entries = routeEntries(routes, input.ranked);
  const byId = new Map(entries.map((entry) => [entry.route.id, entry]));
  const gaps = computeGaps({ ...input, routes }).filter(isWorthShowing);
  const surgeIds = new Set(
    input.slots.filter((slot) => slot.kind === 'surge').map((slot) => slot.id),
  );
  return orderGaps(gaps, entries).map((gap) => ({
    key: gapKey(gap),
    gap,
    // A route can have a short regular slot and a short extra patrol at once, so say which row is which.
    routeName: `${byId.get(gap.routeId)?.route.name ?? gap.routeId}${gap.slotId && surgeIds.has(gap.slotId) ? ', extra patrol' : ''}`,
    level: byId.get(gap.routeId)?.level ?? null,
    windowText: gapWindowText(gap, timeZone),
    sentence: gapSentence(gap),
    canAdd: gap.kind === 'no-slot',
  }));
}
