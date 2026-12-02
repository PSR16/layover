/**
 * Splits reasons so the night panel states night-wide reasons once and a route row adds only
 * what is specific to its riskiest place (spec 4 R26). Both views call this one function.
 * Pure logic, no DOM, network or storage.
 */
import { MAX_ROUTE_REASONS } from './route-risk.ts';
export interface SplitReasons {
  /** The night-wide reasons, unchanged, for the night panel. */
  night: string[];
  /** Place-specific reasons: none of them is in `night`, repeats removed, at most two. */
  route: string[];
}
/** Every route reason that is not night-wide, each once, in order. No limit. */
export function placeSpecificReasons(
  nightReasons: readonly string[],
  routeReasons: readonly string[],
): string[] {
  const night = new Set(nightReasons);
  return [...new Set(routeReasons)].filter((reason) => !night.has(reason));
}
export function splitReasons(
  nightReasons: readonly string[],
  routeReasons: readonly string[],
): SplitReasons {
  return {
    night: [...nightReasons],
    route: placeSpecificReasons(nightReasons, routeReasons).slice(0, MAX_ROUTE_REASONS),
  };
}
