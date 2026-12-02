/**
 * Extra-patrol suggestions (spec 4 R22, R23). Only tonight, only when the night level is `high`
 * (research rule 8, E5: a few nights carry most of the risk), at most the config cap, one per
 * route rated `high` that has a gap. The `elevated` weather floor never triggers one (E4).
 * The text holds the risk word, the route and the window, never a death or bird count
 * (research rule 9). Pure, no DOM, network or storage.
 */
import type { Gap } from './coverage-gaps.ts';
import { surgeSuggestionSentence } from './patrol-copy.ts';
import type { CoordinatorLimits, Slot } from './patrol-types.ts';
import { formatWindow } from './slot-windows.ts';
import type { RiskLevel } from './types.ts';

export interface Suggestion {
  routeId: string;
  /** The patrol window. */
  startsAt: string;
  endsAt: string;
  needed: number;
  /** True while the night uses sample data. */
  sample: boolean;
}

export interface SurgeInput {
  isTonight: boolean;
  nightLevel: RiskLevel | null;
  /** True when the night's data is sample or replay data. */
  nightSample: boolean;
  /** In display order, from `orderGaps`. The first gap of a route decides its place in the list. */
  gaps: readonly Gap[];
  routeLevels: ReadonlyMap<string, RiskLevel | null>;
  slots: readonly Slot[];
  window: { startsAt: string; endsAt: string };
  config: Pick<CoordinatorLimits, 'surgeCap' | 'defaultNeeded'>;
}

function hasSurgeSlot(slots: readonly Slot[], routeId: string, window: SurgeInput['window']) {
  return slots.some(
    (slot) =>
      slot.routeId === routeId &&
      slot.kind === 'surge' &&
      !slot.cancelledAt &&
      slot.startsAt === window.startsAt &&
      slot.endsAt === window.endsAt,
  );
}

function eligibleRoutes(input: SurgeInput): string[] {
  const routeIds: string[] = [];
  for (const gap of input.gaps) {
    if (routeIds.includes(gap.routeId)) continue;
    if (input.routeLevels.get(gap.routeId) !== 'high') continue;
    if (hasSurgeSlot(input.slots, gap.routeId, input.window)) continue;
    routeIds.push(gap.routeId);
  }
  return routeIds;
}

export function suggestSurge(input: SurgeInput): Suggestion[] {
  if (!input.isTonight || input.nightLevel !== 'high') return [];
  const cap = Math.max(0, Math.floor(input.config.surgeCap));
  return eligibleRoutes(input)
    .slice(0, cap)
    .map((routeId) => ({
      routeId,
      startsAt: input.window.startsAt,
      endsAt: input.window.endsAt,
      needed: input.config.defaultNeeded,
      sample: input.nightSample,
    }));
}

/** "Tonight is rated high. Extra patrol for Lakefront south, 5:45 to 7:15." */
export function suggestionText(
  suggestion: Suggestion,
  routeName: string,
  timeZone: string,
): string {
  return surgeSuggestionSentence(
    routeName,
    formatWindow(suggestion.startsAt, suggestion.endsAt, timeZone),
  );
}
