/**
 * Types for patrol routes, slots, claims and people (spec 3 R1, R3, R9). The two interfaces at
 * the bottom are the seams: slots come through a `SlotSource`, claims through a `ClaimStore`,
 * so coordinator slots (spec 4) and shared claims (spec 5) are new modules, not view changes.
 * Pure types, no DOM, network or storage.
 */
export type SlotKind = 'regular' | 'surge';
export type SlotState = 'open' | 'full' | 'ended' | 'cancelled';
export type PatrolSource = 'sample' | 'map';
/** Where a slot came from. Routes only use `PatrolSource`; `coordinator` slots are posted in the app (spec 4 R9). */
export type SlotOrigin = PatrolSource | 'coordinator';

export interface Route {
  id: string;
  name: string;
  /** Ordered building IDs from the spec 2 extract or hotspot match IDs. */
  placeIds: string[];
  /** A missing source counts as sample (spec 3 R33). */
  source: PatrolSource;
  /** Hand-set line for the map, `[latitude, longitude]` points, 2 or more (spec 7 R4, R5). */
  path?: [number, number][];
}

export interface Slot {
  /** `${routeId}:${nightOf}` for sample slots. Views never parse it. */
  id: string;
  routeId: string;
  /** 'YYYY-MM-DD', the date the night started. */
  nightOf: string;
  /** ISO instant, UTC. */
  startsAt: string;
  /** ISO instant, UTC. */
  endsAt: string;
  /** Whole number, 1 or more. */
  needed: number;
  kind: SlotKind;
  source: SlotOrigin;
  /** The creating person's ID, for coordinator slots. */
  createdBy?: string;
  /** ISO instant. A cancelled slot stays stored, cannot be claimed and is ignored by gaps (spec 4 R9). */
  cancelledAt?: string;
  /** ISO instant of the last coordinator change. */
  updatedAt?: string;
}

export interface Claim {
  slotId: string;
  personId: string;
  /** ISO instant. */
  claimedAt: string;
}

export interface Person {
  id: string;
  displayName: string;
  /** Self-declared. Gates nothing (spec 3 R26). */
  trained: boolean;
}

export type ClaimResult =
  | { status: 'claimed'; claim: Claim }
  | { status: 'released' }
  | { status: 'full' | 'ended' | 'cancelled' | 'unknown-slot' | 'storage-failed' }
  | { status: 'overlap'; heldSlotId: string };

export interface ClaimStore {
  list(nightOf: string): Promise<Claim[]>;
  claim(slot: Slot, person: Person, now: Date): Promise<ClaimResult>;
  release(slotId: string, personId: string): Promise<ClaimResult>;
  /** Fires after any change, including changes from other tabs (spec 3 R20). Returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
}

export interface SlotSource {
  id: string;
  load(nightOf: string): Promise<{ slots: Slot[]; savedOn: string }>;
}

/** What a coordinator types in the add form. Clock times are 'HH:MM' in the city time zone. */
export interface SlotDraft {
  routeId: string;
  startClock: string;
  endClock: string;
  needed: number;
  kind: SlotKind;
}
export interface SlotChange {
  needed?: number;
  startClock?: string;
  endClock?: string;
}
export type SlotField = 'start' | 'end' | 'needed' | 'window' | 'night';
export type SlotChangeResult =
  | { status: 'saved'; slot: Slot }
  | { status: 'invalid'; field: SlotField; reason: string }
  | { status: 'duplicate' | 'not-found' | 'ended' | 'has-claims' | 'storage-failed' };
/** Coordinator slots (spec 4 R5). Methods return a result and never throw. */
export interface SlotStore {
  list(nightOf: string): Promise<Slot[]>;
  create(draft: SlotDraft, now: Date): Promise<SlotChangeResult>;
  update(slotId: string, change: SlotChange, now: Date): Promise<SlotChangeResult>;
  cancel(slotId: string, now: Date): Promise<SlotChangeResult>;
  restore(slotId: string, now: Date): Promise<SlotChangeResult>;
  /** Fires after any change, in this tab or another. Returns an unsubscribe. */
  subscribe(listener: () => void): () => void;
}
/** Limits for coordinator slots (spec 4 R16). Values live in `config/coordinator.ts`. */
export interface CoordinatorLimits {
  minMinutes: number;
  maxMinutes: number;
  minNeeded: number;
  maxNeeded: number;
  defaultNeeded: number;
  surgeCap: number;
}
