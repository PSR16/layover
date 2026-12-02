/**
 * The SlotStore behaviour shared by the memory and local stores (spec 4 R5, R6, R21). A backend
 * only reads and writes the saved slots. Every rule comes from `slot-rules.ts`, so limits hold for
 * every backend. Methods return a result and never throw. The claim count for an edit comes from
 * the injected `countClaims`, so there is one source of truth for claims. No network.
 */
import { COORDINATOR_LIMITS } from '../config/coordinator.ts';
import { WINDOW_OFFSETS } from '../config/slots.ts';
import { SAMPLE_ROUTES } from '../data/routes.ts';
import { SLOTS_TONIGHT_ONLY } from '../lib/patrol-copy.ts';
import type {
  CoordinatorLimits,
  Route,
  Slot,
  SlotChangeResult,
  SlotStore,
} from '../lib/patrol-types.ts';
import type { ParsedSlots } from '../lib/slot-serialize.ts';
import {
  applyCancel,
  applyEdit,
  applyRestore,
  localDateOf,
  validateNewSlot,
  type SlotRuleResult,
} from '../lib/slot-rules.ts';
import { slotWindow } from '../lib/slot-windows.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import type { Location } from '../lib/types.ts';

export interface SlotBackend {
  read(): ParsedSlots;
  /** Never throws. A backend that cannot keep the data on disk keeps it in memory. */
  write(slots: Slot[]): void;
  isPersistent(): boolean;
}

export interface SlotStoreOptions {
  /** Where the patrol is and its time zone. */
  location: Pick<Location, 'latitude' | 'longitude' | 'timeZone'>;
  /** Unique ID for a new slot (R21). Injected so tests are deterministic. */
  newId: () => string;
  /** People holding a slot, so an edit cannot go below it (R18). Defaults to none. */
  countClaims?: (slotId: string) => Promise<number> | number;
  /** The creating person's ID. */
  createdBy?: () => string;
  routes?: readonly Route[];
  limits?: CoordinatorLimits;
}

export interface SlotStoreCore extends SlotStore {
  /**
   * Keeps a copy of a slot from another source (a sample slot) so it can be edited or cancelled.
   * The copy has the same ID, so it wins the merge (spec 4 R7). It changes nothing a person sees
   * and tells no subscriber. A slot that is already kept, or that has ended, is left as it is.
   */
  adopt(slot: Slot, now: Date): Promise<SlotChangeResult>;
  isPersistent(): boolean;
  /** True once after saved slots were found damaged, so the view says it once (R6). */
  consumeDamageNotice(): boolean;
  /** Tells subscribers that the saved slots changed somewhere else. */
  notifyExternalChange(): void;
}

interface Context {
  backend: SlotBackend;
  options: SlotStoreOptions;
  listeners: Set<() => void>;
  damage: { pending: boolean };
}

const ID_ATTEMPTS = 5;
const FAILED: SlotChangeResult = { status: 'storage-failed' };

function readSaved(context: Context): Slot[] {
  const parsed = context.backend.read();
  if (parsed.damaged) context.damage.pending = true;
  return parsed.slots;
}

function notify(context: Context): void {
  for (const listener of [...context.listeners]) {
    try {
      listener();
    } catch {
      // One failing listener must not stop the others or the save.
    }
  }
}

function guarded(action: () => SlotChangeResult): SlotChangeResult {
  try {
    return action();
  } catch {
    return FAILED;
  }
}

/** Saves the new list when the rule accepted the change; other results pass through. */
function persist(context: Context, saved: Slot[], outcome: SlotRuleResult): SlotChangeResult {
  if (outcome.status !== 'ok') return outcome;
  const { slot } = outcome;
  const exists = saved.some((entry) => entry.id === slot.id);
  const next = exists
    ? saved.map((entry) => (entry.id === slot.id ? slot : entry))
    : [...saved, slot];
  context.backend.write(next);
  notify(context);
  return { status: 'saved', slot };
}

function freshId(context: Context, saved: readonly Slot[]): string | null {
  for (let attempt = 0; attempt < ID_ATTEMPTS; attempt += 1) {
    const id = context.options.newId();
    if (!saved.some((slot) => slot.id === id)) return id;
  }
  return null;
}

/** The local calendar day of the patrol window of a night, which the clock text refers to. */
function windowDate(context: Context, nightOf: string): string | null {
  try {
    return localDateOf(
      slotWindow(nightOf, context.options.location, WINDOW_OFFSETS).endsAt,
      context.options.location.timeZone,
    );
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function createSlot(context: Context, draft: Parameters<SlotStore['create']>[0], now: Date) {
  const { options } = context;
  const route = (options.routes ?? SAMPLE_ROUTES).find((entry) => entry.id === draft.routeId);
  if (!route) return { status: 'not-found' } as const;
  const nightOf = nightOfTonight(now, options.location);
  const localDate = windowDate(context, nightOf);
  if (!localDate) return { status: 'invalid', field: 'night', reason: SLOTS_TONIGHT_ONLY } as const;
  const saved = readSaved(context);
  const id = freshId(context, saved);
  if (!id) return FAILED;
  const outcome = validateNewSlot(draft, {
    route,
    slots: saved.filter((slot) => slot.nightOf === nightOf),
    now,
    limits: options.limits ?? COORDINATOR_LIMITS,
    nightOf,
    localDate,
    timeZone: options.location.timeZone,
    isTonight: true,
    id,
    createdBy: options.createdBy?.() ?? 'coordinator',
  });
  return persist(context, saved, outcome);
}

function adoptSlot(context: Context, slot: Slot, now: Date): SlotChangeResult {
  const saved = readSaved(context);
  const kept = saved.find((entry) => entry.id === slot.id);
  if (kept) return { status: 'saved', slot: kept };
  if (now.getTime() >= Date.parse(slot.endsAt)) return { status: 'ended' };
  const copy: Slot = {
    ...slot,
    source: 'coordinator',
    createdBy: context.options.createdBy?.() ?? 'coordinator',
    updatedAt: now.toISOString(),
  };
  context.backend.write([...saved, copy]);
  return { status: 'saved', slot: copy };
}
function changeSlot(
  context: Context,
  slotId: string,
  apply: (slot: Slot, localDate: string) => SlotRuleResult,
): SlotChangeResult {
  const saved = readSaved(context);
  const slot = saved.find((entry) => entry.id === slotId);
  if (!slot) return { status: 'not-found' };
  const localDate =
    windowDate(context, slot.nightOf) ??
    localDateOf(slot.endsAt, context.options.location.timeZone);
  return persist(context, saved, apply(slot, localDate));
}

async function claimCountOf(context: Context, slotId: string): Promise<number | null> {
  try {
    const count = await context.options.countClaims?.(slotId);
    return typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : 0;
  } catch {
    return null;
  }
}

async function updateSlot(
  context: Context,
  slotId: string,
  change: Parameters<SlotStore['update']>[1],
  now: Date,
): Promise<SlotChangeResult> {
  const claimCount = await claimCountOf(context, slotId);
  if (claimCount === null) return FAILED;
  return guarded(() =>
    changeSlot(context, slotId, (slot, localDate) =>
      applyEdit(slot, change, {
        claimCount,
        now,
        limits: context.options.limits ?? COORDINATOR_LIMITS,
        timeZone: context.options.location.timeZone,
        localDate,
      }),
    ),
  );
}

export function createSlotStoreCore(
  backend: SlotBackend,
  options: SlotStoreOptions,
): SlotStoreCore {
  const context: Context = { backend, options, listeners: new Set(), damage: { pending: false } };
  return {
    async list(nightOf) {
      try {
        return readSaved(context).filter((slot) => slot.nightOf === nightOf);
      } catch {
        return [];
      }
    },
    async create(draft, now) {
      return guarded(() => createSlot(context, draft, now));
    },
    update: (slotId, change, now) => updateSlot(context, slotId, change, now),
    adopt: async (slot, now) => guarded(() => adoptSlot(context, slot, now)),
    async cancel(slotId, now) {
      return guarded(() => changeSlot(context, slotId, (slot) => applyCancel(slot, now)));
    },
    async restore(slotId, now) {
      return guarded(() => changeSlot(context, slotId, (slot) => applyRestore(slot, now)));
    },
    subscribe(listener) {
      context.listeners.add(listener);
      return () => {
        context.listeners.delete(listener);
      };
    },
    isPersistent: () => backend.isPersistent(),
    consumeDamageNotice() {
      const { pending } = context.damage;
      context.damage.pending = false;
      return pending;
    },
    notifyExternalChange: () => notify(context),
  };
}
