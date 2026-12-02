/**
 * What the routes section shows, as plain data (spec 3 R29 to R35, R42, R43): each route with its
 * level, reasons, open slot lines and a status word, ranked by `rankRoutes`, plus the one notice
 * for the whole list. Pure logic, no DOM, network or storage.
 */
import {
  ALL_SLOTS_ENDED,
  ALL_SLOTS_FULL,
  NO_SLOTS_POSTED,
  ROUTE_ENDED,
  ROUTE_FROM_TONIGHT,
  ROUTE_FULLY_STAFFED,
  ROUTE_NO_SLOTS,
  SLOTS_TONIGHT_ONLY,
  filledCount,
  overlapMessage,
} from './patrol-copy.ts';
import { describeSlot } from './claim-message.ts';
import { findOverlappingHold } from './claim-rules.ts';
import { countClaims, slotState } from './slot-state.ts';
import { formatWindow } from './slot-windows.ts';
import { splitReasons } from './reason-split.ts';
import { rankRoutes, routeLevel, type RouteRisk } from './route-risk.ts';
import type { RankedCandidate } from './place-ranking.ts';
import type { Claim, Route, Slot, SlotState } from './patrol-types.ts';
export interface SlotLine {
  id: string;
  routeName: string;
  /** The person holds this slot (R37). */
  mine: boolean;
  /** Why the person cannot claim it, when a held slot overlaps (R36). Null otherwise. */
  holdText: string | null;
  isSample: boolean;
  windowText: string;
  filledText: string;
  surge: boolean;
  state: SlotState;
}
export interface RouteRow extends RouteRisk {
  route: Route;
  slotLines: SlotLine[];
  /** "Fully staffed", "Patrol ended" or "No slots posted" when no slot is open. */
  statusText: string | null;
  isSample: boolean;
  /** Set when the route has a level but no place-specific reason (spec 4 R26). */
  fromTonightText?: string;
}
export interface RouteRowInput {
  routes: Route[];
  slots: Slot[];
  claims: Claim[];
  ranked: RankedCandidate[];
  names: Record<string, string>;
  now: Date;
  timeZone: string;
  /**
   * The night panel's reasons. When given, a row shows only its place-specific reasons and says
   * "Rated from tonight's conditions." when it has none (spec 4 R26).
   */
  nightReasons?: readonly string[];
  /** The person on this device, if known. Without one no slot is mine and none is held. */
  personId?: string;
}
function holdTextOf(input: RouteRowInput, slot: Slot): string | null {
  const { personId } = input;
  if (!personId) return null;
  const slotsById = new Map(input.slots.map((entry) => [entry.id, entry]));
  const held = findOverlappingHold(input.claims, slot, personId, slotsById);
  const lookup = { slots: input.slots, routes: input.routes, timeZone: input.timeZone };
  const text = held ? describeSlot(lookup, held.id) : null;
  return text ? overlapMessage(text.routeName, text.windowText) : null;
}
/** Coordinator slots are real posts, not sample data (spec 4 R9). */
function isSampleSlot(slot: Slot): boolean {
  return slot.source !== 'map' && slot.source !== 'coordinator';
}

function lineOf(slot: Slot, route: Route, input: RouteRowInput): SlotLine {
  const { claims, now, timeZone, personId } = input;
  const mine = claims.some((claim) => claim.slotId === slot.id && claim.personId === personId);
  return {
    id: slot.id,
    routeName: route.name,
    mine,
    holdText: mine ? null : holdTextOf(input, slot),
    isSample: isSampleSlot(slot),
    windowText: formatWindow(slot.startsAt, slot.endsAt, timeZone),
    filledText: filledCount(countClaims(claims, slot.id), slot.needed),
    surge: slot.kind === 'surge',
    state: slotState(slot, claims, now),
  };
}
function statusOf(allLines: SlotLine[]): string | null {
  const lines = allLines.filter((line) => line.state !== 'cancelled');
  if (lines.some((line) => line.state === 'open')) return null;
  if (lines.length === 0) return ROUTE_NO_SLOTS;
  return lines.some((line) => line.state === 'full') ? ROUTE_FULLY_STAFFED : ROUTE_ENDED;
}
function earliestOpenStart(slots: Slot[], states: Map<string, SlotState>): string | null {
  const starts = slots
    .filter((slot) => states.get(slot.id) === 'open')
    .map((slot) => slot.startsAt);
  return starts.length === 0 ? null : starts.sort()[0];
}
/** A route is sample data when its source is not the map (R33). */
export function isSampleRoute(route: Route): boolean {
  return route.source !== 'map';
}
function withSplitReasons<Risk extends RouteRisk>(
  risk: Risk,
  nightReasons: readonly string[] | undefined,
): Risk & { fromTonightText?: string } {
  if (!nightReasons || risk.level === null) return risk;
  const { route } = splitReasons(nightReasons, risk.allReasons);
  if (route.length === 0) return { ...risk, reasons: [], fromTonightText: ROUTE_FROM_TONIGHT };
  return { ...risk, reasons: route };
}
function rowFor(input: RouteRowInput, route: Route): { row: RouteRow; openStart: string | null } {
  const mine = input.slots.filter((slot) => slot.routeId === route.id);
  const allLines = mine.map((slot) => lineOf(slot, route, input));
  const states = new Map(allLines.map((line) => [line.id, line.state]));
  const row: RouteRow = {
    ...withSplitReasons(routeLevel(route, input.ranked, input.names), input.nightReasons),
    route,
    slotLines: allLines.filter(
      (line) => line.state === 'open' || (line.mine && line.state !== 'ended'),
    ),
    statusText: statusOf(allLines),
    isSample: isSampleRoute(route) || mine.some(isSampleSlot),
  };
  return { row, openStart: earliestOpenStart(mine, states) };
}
/** Routes ranked by level, then earliest open window, then ID (R31). */
export function buildRouteRows(input: RouteRowInput): RouteRow[] {
  const built = input.routes.map((route) => rowFor(input, route));
  const starts = new Map(built.map((entry) => [entry.row.route.id, entry.openStart]));
  return rankRoutes(
    built.map((entry) => entry.row),
    (row) => starts.get(row.route.id) ?? null,
  );
}
/** The one line above the list: why there is nothing to claim, if there is nothing (R42, R43). */
export function listNotice(
  slots: Slot[],
  claims: Claim[],
  now: Date,
  isReplay: boolean,
): string | null {
  if (isReplay) return SLOTS_TONIGHT_ONLY;
  const live = slots.filter((slot) => !slot.cancelledAt);
  if (live.length === 0) return NO_SLOTS_POSTED;
  const states = live.map((slot) => slotState(slot, claims, now));
  if (states.includes('open')) return null;
  return states.every((state) => state === 'ended') ? ALL_SLOTS_ENDED : ALL_SLOTS_FULL;
}
