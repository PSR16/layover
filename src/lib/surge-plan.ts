/**
 * What the "Post extra patrol" line works from (spec 4 R22, R23): the patrol window in whole
 * minutes (so a posted slot matches the window `suggestSurge` checks and the suggestion does not
 * come back), the draft a suggestion posts, and the lines still worth showing after a post.
 * Pure logic, no DOM, network or storage.
 */
import { instantToClock } from './slot-clock.ts';
import type { Slot, SlotDraft } from './patrol-types.ts';
import type { Suggestion } from './surge-suggestions.ts';

const MILLISECONDS_PER_MINUTE = 60_000;

/** Start rounded down and end rounded up to a whole minute, as slots are posted (gap-display.ts). */
export function snapWindow(window: { startsAt: string; endsAt: string }): {
  startsAt: string;
  endsAt: string;
} {
  const snap = (text: string, round: (value: number) => number) =>
    new Date(
      round(Date.parse(text) / MILLISECONDS_PER_MINUTE) * MILLISECONDS_PER_MINUTE,
    ).toISOString();
  return { startsAt: snap(window.startsAt, Math.floor), endsAt: snap(window.endsAt, Math.ceil) };
}

/** The slot a suggestion posts: kind `surge`, the suggested people and window, in the city's clock. */
export function surgeDraft(suggestion: Suggestion, timeZone: string): SlotDraft {
  return {
    routeId: suggestion.routeId,
    startClock: instantToClock(suggestion.startsAt, timeZone),
    endClock: instantToClock(suggestion.endsAt, timeZone),
    needed: suggestion.needed,
    kind: 'surge',
  };
}

/** A posted line stays until its slot is cancelled. A slot not yet in the loaded list still counts. */
export function stillPosted(slots: readonly Slot[], slotId: string): boolean {
  return !slots.some((slot) => slot.id === slotId && slot.cancelledAt);
}
