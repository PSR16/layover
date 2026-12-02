/**
 * Coverage gaps (spec 4 R10 to R13): where a route still needs a person. The only place gaps are
 * computed. Cancelled slots are ignored, time before `now` is ignored, and half-open intervals
 * keep back-to-back slots from double counting. Pure logic, no DOM, network or storage.
 */
import {
  cutAt,
  mergeIntervals,
  overlaps,
  subtractIntervals,
  type Interval,
} from './interval-math.ts';
import type { Claim, Route, Slot } from './patrol-types.ts';
import { rankRoutes, type RouteEntry } from './route-risk.ts';
import { countClaims } from './slot-state.ts';
export type GapKind = 'no-slot' | 'no-volunteer' | 'short';
export interface Gap {
  routeId: string;
  kind: GapKind;
  /** ISO instant. */
  startsAt: string;
  endsAt: string;
  /** For `short`. A `no-volunteer` gap lies over one or more slots, so it carries none. */
  slotId?: string;
  /** For `short`: how many more people the slot needs. */
  stillNeeded?: number;
}
export interface GapInput {
  routes: readonly Route[];
  slots: readonly Slot[];
  claims: readonly Claim[];
  window: { startsAt: string; endsAt: string };
  now: Date;
}
const toInterval = (slot: Slot): Interval => [Date.parse(slot.startsAt), Date.parse(slot.endsAt)];
const iso = (time: number): string => new Date(time).toISOString();
function uncoveredKind(piece: Interval, slotIntervals: readonly Interval[]): GapKind {
  return slotIntervals.some((interval) => overlaps(piece, interval)) ? 'no-volunteer' : 'no-slot';
}
/** Joins neighbouring pieces of the same kind so a row never repeats. */
function joinSameKind(gaps: Gap[]): Gap[] {
  const joined: Gap[] = [];
  for (const gap of gaps) {
    const last = joined.at(-1);
    if (last && last.kind === gap.kind && last.endsAt === gap.startsAt) last.endsAt = gap.endsAt;
    else joined.push({ ...gap });
  }
  return joined;
}
function uncoveredGaps(
  route: Route,
  slots: readonly Slot[],
  claims: readonly Claim[],
  span: Interval,
): Gap[] {
  const claimed = mergeIntervals(
    slots.filter((slot) => countClaims(claims, slot.id) > 0).map(toInterval),
  );
  const slotIntervals = slots.map(toInterval);
  const points = slotIntervals.flat();
  const pieces = subtractIntervals(span, claimed).flatMap((piece) => cutAt(piece, points));
  return joinSameKind(
    pieces.map((piece) => ({
      routeId: route.id,
      kind: uncoveredKind(piece, slotIntervals),
      startsAt: iso(piece[0]),
      endsAt: iso(piece[1]),
    })),
  );
}
function shortGaps(slots: readonly Slot[], claims: readonly Claim[], now: Date): Gap[] {
  const gaps: Gap[] = [];
  for (const slot of slots) {
    const held = countClaims(claims, slot.id);
    const end = Date.parse(slot.endsAt);
    if (held === 0 || held >= slot.needed || end <= now.getTime()) continue;
    const start = Math.max(Date.parse(slot.startsAt), now.getTime());
    gaps.push({
      routeId: slot.routeId,
      kind: 'short',
      startsAt: iso(start),
      endsAt: iso(end),
      slotId: slot.id,
      stillNeeded: slot.needed - held,
    });
  }
  return gaps;
}
/** Unordered gaps for every route. Use `orderGaps` for display order. */
export function computeGaps(input: GapInput): Gap[] {
  const lower = Math.max(input.now.getTime(), Date.parse(input.window.startsAt));
  const span: Interval = [lower, Date.parse(input.window.endsAt)];
  if (!Number.isFinite(span[0]) || !Number.isFinite(span[1]) || span[0] >= span[1]) return [];
  return input.routes.flatMap((route) => {
    const routeSlots = input.slots.filter((slot) => slot.routeId === route.id && !slot.cancelledAt);
    return [
      ...uncoveredGaps(route, routeSlots, input.claims, span),
      ...shortGaps(routeSlots, input.claims, input.now),
    ];
  });
}
function text(first: string, second: string): number {
  if (first === second) return 0;
  return first < second ? -1 : 1;
}
function stableKey(gap: Gap): string {
  return [gap.routeId, gap.startsAt, gap.endsAt, gap.kind, gap.slotId ?? ''].join('|');
}
/**
 * Highest route level first (not rated last), then earliest start, then route ID, through
 * `rankRoutes`. Equal gaps fall back to a fixed key, so input order never matters.
 */
export function orderGaps(gaps: readonly Gap[], routeEntries: readonly RouteEntry[]): Gap[] {
  const levels = new Map(routeEntries.map((entry) => [entry.route.id, entry]));
  const wrapped = [...gaps]
    .sort((first, second) => text(stableKey(first), stableKey(second)))
    .map((gap) => {
      const entry = levels.get(gap.routeId);
      return { route: entry?.route ?? stubRoute(gap.routeId), level: entry?.level ?? null, gap };
    });
  return rankRoutes(wrapped, (entry) => entry.gap.startsAt).map((entry) => entry.gap);
}
function stubRoute(routeId: string): Route {
  return { id: routeId, name: routeId, placeIds: [], source: 'sample' };
}
