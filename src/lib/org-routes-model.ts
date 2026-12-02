/**
 * What the organization routes section shows, as plain data (spec 4 R1, R16 to R21): each route
 * ranked as in the volunteer view, with every slot of the route (open, full, cancelled and
 * ended) and what a coordinator may do with it. Pure logic, no DOM, network or storage.
 */
import { CANCELLED_LABEL, ENDED_LABEL, cancelledHeld, filledCount } from './patrol-copy.ts';
import { FULL_LABEL, OPEN_LABEL } from './slot-editor-copy.ts';
import { instantToClock } from './slot-clock.ts';
import type { Claim, Route, Slot, SlotState } from './patrol-types.ts';
import type { RankedCandidate } from './place-ranking.ts';
import { buildRouteRows, type RouteRow } from './route-rows.ts';
import { countClaims, hasEnded, slotState } from './slot-state.ts';
import { formatWindow } from './slot-windows.ts';

export interface OrgSlotLine {
  id: string;
  routeId: string;
  routeName: string;
  windowText: string;
  /** "2 of 3 filled". A staffing number. */
  filledText: string;
  /** The state as a word on the board: Open, Full, Cancelled or Ended. */
  stateWord: string;
  state: SlotState;
  /** The window has passed: no edit, cancel or restore (R20). */
  ended: boolean;
  cancelled: boolean;
  surge: boolean;
  claimCount: number;
  /** "2 people hold this slot. They see it as cancelled." on a cancelled slot with claims (R19). */
  heldText: string | null;
  /** Clock text in the city time zone, the form's starting values. */
  startClock: string;
  endClock: string;
  needed: number;
  slot: Slot;
}

export interface OrgRouteRow {
  row: RouteRow;
  slots: OrgSlotLine[];
}

export interface OrgRoutesInput {
  routes: Route[];
  slots: Slot[];
  claims: Claim[];
  ranked: RankedCandidate[];
  nightReasons: readonly string[];
  now: Date;
  timeZone: string;
}

function stateWordOf(state: SlotState, ended: boolean): string {
  if (ended) return ENDED_LABEL;
  if (state === 'cancelled') return CANCELLED_LABEL;
  return state === 'full' ? FULL_LABEL : OPEN_LABEL;
}

function lineOf(slot: Slot, route: Route, input: OrgRoutesInput): OrgSlotLine {
  const { claims, now, timeZone } = input;
  const claimCount = countClaims(claims, slot.id);
  const ended = hasEnded(slot, now);
  const state = slotState(slot, claims, now);
  return {
    id: slot.id,
    routeId: route.id,
    routeName: route.name,
    windowText: formatWindow(slot.startsAt, slot.endsAt, timeZone),
    filledText: filledCount(claimCount, slot.needed),
    stateWord: stateWordOf(state, ended),
    state,
    ended,
    cancelled: Boolean(slot.cancelledAt),
    surge: slot.kind === 'surge',
    claimCount,
    heldText: slot.cancelledAt && claimCount > 0 && !ended ? cancelledHeld(claimCount) : null,
    startClock: instantToClock(slot.startsAt, timeZone),
    endClock: instantToClock(slot.endsAt, timeZone),
    needed: slot.needed,
    slot,
  };
}

/** Routes in the volunteer view's order, each with all its slots by start time. */
export function buildOrgRoutes(input: OrgRoutesInput): OrgRouteRow[] {
  const rows = buildRouteRows({ ...input, names: {}, nightReasons: input.nightReasons });
  return rows.map((row) => ({
    row,
    slots: input.slots
      .filter((slot) => slot.routeId === row.route.id)
      .sort((first, second) => first.startsAt.localeCompare(second.startsAt))
      .map((slot) => lineOf(slot, row.route, input)),
  }));
}
