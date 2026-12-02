/**
 * Coordinator slot rules (spec 4 R16 to R21). Every function returns a result and a new slot,
 * never changes its input and never touches claims. Pure, no DOM, network or storage.
 */
import {
  SLOT_END_BEFORE_START,
  SLOT_END_INVALID,
  SLOT_NEEDED_INVALID,
  SLOT_START_INVALID,
  SLOT_TOO_LONG,
  SLOT_TOO_SHORT,
  SLOT_WINDOW_PASSED,
  SLOTS_TONIGHT_ONLY,
  neededBelowClaims,
} from './patrol-copy.ts';
import { clockToInstant, minutesBetween } from './slot-clock.ts';
import type {
  CoordinatorLimits,
  Route,
  Slot,
  SlotChange,
  SlotDraft,
  SlotField,
} from './patrol-types.ts';

export { clockToInstant, instantToClock, localDateOf } from './slot-clock.ts';

export type SlotRuleResult =
  | { status: 'ok'; slot: Slot }
  | { status: 'invalid'; field: SlotField; reason: string }
  | { status: 'duplicate' | 'ended' | 'has-claims' };

type Invalid = Extract<SlotRuleResult, { status: 'invalid' }>;

/** What the rules need to know besides the draft. `localDate` is the patrol window's calendar day. */
export interface SlotRuleContext {
  route: Route;
  slots: readonly Slot[];
  now: Date;
  limits: CoordinatorLimits;
  nightOf: string;
  localDate: string;
  timeZone: string;
  isTonight: boolean;
  /** From the injected ID generator, unique across slots (R21). */
  id: string;
  createdBy: string;
}

function invalid(field: SlotField, reason: string): Invalid {
  return { status: 'invalid', field, reason };
}

function checkNeeded(
  needed: number,
  limits: CoordinatorLimits,
  claimCount: number,
): Invalid | null {
  const whole = Number.isInteger(needed);
  if (!whole || needed < limits.minNeeded || needed > limits.maxNeeded) {
    return invalid('needed', SLOT_NEEDED_INVALID);
  }
  return needed < claimCount ? invalid('needed', neededBelowClaims(claimCount)) : null;
}

function checkWindow(
  startsAt: string,
  endsAt: string,
  limits: CoordinatorLimits,
  now: Date,
): Invalid | null {
  const minutes = minutesBetween(startsAt, endsAt);
  if (minutes <= 0) return invalid('end', SLOT_END_BEFORE_START);
  if (minutes < limits.minMinutes) return invalid('window', SLOT_TOO_SHORT);
  if (minutes > limits.maxMinutes) return invalid('window', SLOT_TOO_LONG);
  return now.getTime() >= Date.parse(endsAt) ? invalid('window', SLOT_WINDOW_PASSED) : null;
}

interface Instants {
  startsAt: string;
  endsAt: string;
}

function readInstants(
  startClock: string,
  endClock: string,
  localDate: string,
  timeZone: string,
): Instants | Invalid {
  const startsAt = clockToInstant(localDate, startClock, timeZone);
  if (!startsAt) return invalid('start', SLOT_START_INVALID);
  const endsAt = clockToInstant(localDate, endClock, timeZone);
  return endsAt ? { startsAt, endsAt } : invalid('end', SLOT_END_INVALID);
}

function isInvalid(value: Instants | Invalid): value is Invalid {
  return 'status' in value;
}

function isDuplicate(slots: readonly Slot[], routeId: string, instants: Instants): boolean {
  return slots.some(
    (slot) =>
      !slot.cancelledAt &&
      slot.routeId === routeId &&
      slot.startsAt === instants.startsAt &&
      slot.endsAt === instants.endsAt,
  );
}

export function validateNewSlot(draft: SlotDraft, context: SlotRuleContext): SlotRuleResult {
  const { limits, now } = context;
  if (!context.isTonight) return invalid('night', SLOTS_TONIGHT_ONLY);
  const instants = readInstants(
    draft.startClock,
    draft.endClock,
    context.localDate,
    context.timeZone,
  );
  if (isInvalid(instants)) return instants;
  const problem =
    checkWindow(instants.startsAt, instants.endsAt, limits, now) ??
    checkNeeded(draft.needed, limits, 0);
  if (problem) return problem;
  if (isDuplicate(context.slots, draft.routeId, instants)) return { status: 'duplicate' };
  const slot: Slot = {
    id: context.id,
    routeId: draft.routeId,
    nightOf: context.nightOf,
    ...instants,
    needed: draft.needed,
    kind: draft.kind,
    source: 'coordinator',
    createdBy: context.createdBy,
    updatedAt: now.toISOString(),
  };
  return { status: 'ok', slot };
}

export interface EditContext {
  claimCount: number;
  now: Date;
  limits: CoordinatorLimits;
  timeZone: string;
  localDate: string;
}

function hasEnded(slot: Slot, now: Date): boolean {
  return now.getTime() >= Date.parse(slot.endsAt);
}

function editedInstants(slot: Slot, change: SlotChange, context: EditContext): Instants | Invalid {
  const { timeZone, localDate } = context;
  const startsAt = change.startClock
    ? clockToInstant(localDate, change.startClock, timeZone)
    : slot.startsAt;
  const endsAt = change.endClock
    ? clockToInstant(localDate, change.endClock, timeZone)
    : slot.endsAt;
  if (!startsAt) return invalid('start', SLOT_START_INVALID);
  if (!endsAt) return invalid('end', SLOT_END_INVALID);
  return { startsAt, endsAt };
}

function editProblem(
  slot: Slot,
  needed: number,
  instants: Instants,
  context: EditContext,
): Invalid | null {
  const { now, limits, claimCount } = context;
  const moved = instants.startsAt !== slot.startsAt || instants.endsAt !== slot.endsAt;
  return (
    checkNeeded(needed, limits, claimCount) ??
    (moved ? checkWindow(instants.startsAt, instants.endsAt, limits, now) : null)
  );
}

export function applyEdit(slot: Slot, change: SlotChange, context: EditContext): SlotRuleResult {
  const { now, claimCount } = context;
  if (hasEnded(slot, now)) return { status: 'ended' };
  const instants = editedInstants(slot, change, context);
  if (isInvalid(instants)) return instants;
  const moved = instants.startsAt !== slot.startsAt || instants.endsAt !== slot.endsAt;
  if (moved && claimCount > 0) return { status: 'has-claims' };
  const needed = change.needed ?? slot.needed;
  const problem = editProblem(slot, needed, instants, context);
  if (problem) return problem;
  return { status: 'ok', slot: { ...slot, ...instants, needed, updatedAt: now.toISOString() } };
}

export function applyCancel(slot: Slot, now: Date): SlotRuleResult {
  if (hasEnded(slot, now)) return { status: 'ended' };
  if (slot.cancelledAt) return { status: 'ok', slot: { ...slot } };
  const stamp = now.toISOString();
  return { status: 'ok', slot: { ...slot, cancelledAt: stamp, updatedAt: stamp } };
}

export function applyRestore(slot: Slot, now: Date): SlotRuleResult {
  if (hasEnded(slot, now)) return { status: 'ended' };
  const restored: Slot = { ...slot, updatedAt: now.toISOString() };
  delete restored.cancelledAt;
  return { status: 'ok', slot: restored };
}
