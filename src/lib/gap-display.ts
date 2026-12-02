/**
 * How a coverage gap reads on a departures-board row (spec 4 R14): the sentence, the window in
 * the city time zone, and the clock times an "Add slot" action posts. Pure logic, no DOM,
 * network or storage.
 */
import type { Gap } from './coverage-gaps.ts';
import { GAP_NO_SLOT, GAP_NO_VOLUNTEER, moreNeeded } from './patrol-copy.ts';
import { instantToClock } from './slot-clock.ts';
import { formatWindow } from './slot-windows.ts';

const MILLISECONDS_PER_MINUTE = 60_000;

export function gapSentence(gap: Gap): string {
  if (gap.kind === 'no-slot') return GAP_NO_SLOT;
  if (gap.kind === 'no-volunteer') return GAP_NO_VOLUNTEER;
  return moreNeeded(gap.stillNeeded ?? 1);
}

export function gapWindowText(gap: Gap, timeZone: string): string {
  return formatWindow(gap.startsAt, gap.endsAt, timeZone);
}

/** A key that is the same for the same gap, so a redraw can keep focus on it. */
export function gapKey(gap: Gap): string {
  return [gap.routeId, gap.kind, gap.startsAt, gap.slotId ?? ''].join('|');
}

/**
 * The clock times to post for a gap, in whole minutes: the start rounded down and the end rounded
 * up, so the new slot covers the whole gap and leaves no sliver of a few seconds uncovered.
 */
export function gapClockTimes(
  gap: Gap,
  timeZone: string,
): { startClock: string; endClock: string } {
  const start = Math.floor(Date.parse(gap.startsAt) / MILLISECONDS_PER_MINUTE);
  const end = Math.ceil(Date.parse(gap.endsAt) / MILLISECONDS_PER_MINUTE);
  const clock = (minutes: number) =>
    instantToClock(new Date(minutes * MILLISECONDS_PER_MINUTE).toISOString(), timeZone);
  return { startClock: clock(start), endClock: clock(end) };
}
