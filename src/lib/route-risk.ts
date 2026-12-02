/**
 * Route level and route order (spec 3 R29, R31). A route is as risky as its riskiest scored
 * place. A route with no scored place has no level, and says so instead of showing `low`.
 * Only the three level words leave this module, never a number. Pure logic, no DOM.
 */
import { ROUTE_NOT_RATED } from './patrol-copy.ts';
import { describePlace } from './place-description.ts';
import type { RankedCandidate } from './place-ranking.ts';
import type { Route } from './patrol-types.ts';
import type { RiskLevel } from './types.ts';

export const MAX_ROUTE_REASONS = 2;
export { ROUTE_NOT_RATED };

export interface RouteRisk {
  level: RiskLevel | null;
  /** At most two plain reasons, from the route's riskiest place. Empty when not rated. */
  reasons: string[];
  /** Every plain reason of that place, before the limit of two. `splitReasons` works from this. */
  allReasons: string[];
  /** Names (or IDs when no name is known) of places the ranking did not score. */
  missing: string[];
  /** Set when `level` is null. */
  notRatedText?: string;
}

export interface RouteEntry {
  route: Route;
  level: RiskLevel | null;
}

const LEVEL_ORDER: Record<RiskLevel, number> = { low: 0, elevated: 1, high: 2 };

function levelOrder(level: RiskLevel | null): number {
  return level === null ? -1 : LEVEL_ORDER[level];
}

function scoredPlacesOf(route: Route, ranked: RankedCandidate[]): RankedCandidate[] {
  const wanted = new Set(route.placeIds);
  return ranked.filter((entry) => wanted.has(String(entry.candidate.place.id)));
}

function highestOf(scored: RankedCandidate[]): RankedCandidate {
  return scored.reduce((best, entry) =>
    levelOrder(entry.level) > levelOrder(best.level) ? entry : best,
  );
}

function unknownPlaces(
  route: Route,
  scored: RankedCandidate[],
  names: Record<string, string>,
): string[] {
  const scoredIds = new Set(scored.map((entry) => String(entry.candidate.place.id)));
  const unknown = route.placeIds.filter((id) => !scoredIds.has(id));
  return [...new Set(unknown)].map((id) => (Object.hasOwn(names, id) ? names[id] : id));
}

/** The route's level from the ranked places of the chosen night. */
export function routeLevel(
  route: Route,
  ranked: RankedCandidate[],
  names: Record<string, string> = {},
): RouteRisk {
  const scored = scoredPlacesOf(route, ranked);
  const missing = unknownPlaces(route, scored, names);
  if (scored.length === 0) {
    return { level: null, reasons: [], allReasons: [], missing, notRatedText: ROUTE_NOT_RATED };
  }
  const top = highestOf(scored);
  const allReasons = describePlace(top).reasons;
  return { level: top.level, reasons: allReasons.slice(0, MAX_ROUTE_REASONS), allReasons, missing };
}

function compareText(first: string, second: string): number {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
}

function compareWindows(first: string | null, second: string | null): number {
  if (first === second) {
    return 0;
  }
  if (first === null) {
    return 1;
  }
  if (second === null) {
    return -1;
  }
  return compareText(first, second);
}

/**
 * Highest level first, then earliest open window (none last), then route ID. The same entries
 * in any input order give the same order. The input list is not changed.
 */
export function rankRoutes<Entry extends RouteEntry>(
  entries: Entry[],
  openWindowStart: (entry: Entry) => string | null,
): Entry[] {
  return [...entries].sort(
    (first, second) =>
      levelOrder(second.level) - levelOrder(first.level) ||
      compareWindows(openWindowStart(first), openWindowStart(second)) ||
      compareText(first.route.id, second.route.id),
  );
}
