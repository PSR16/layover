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
/**
 * Reasons for a list of routes where each reason is written once: a later route drops a sentence
 * an earlier route already shows. Used on the org board so "Large areas of lit glass." is not repeated.
 */
export function withoutRepeatedReasons(lists: readonly (readonly string[])[]): string[][] {
  const seen = new Set<string>();
  return lists.map((reasons) => {
    const fresh = reasons.filter((reason) => !seen.has(reason));
    for (const reason of fresh) seen.add(reason);
    return fresh;
  });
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
