/**
 * Types for patrol routes, slots, claims and people (spec 3 R1, R3, R9). The two interfaces at
 * the bottom are the seams: slots come through a `SlotSource`, claims through a `ClaimStore`,
 * so coordinator slots (spec 4) and shared claims (spec 5) are new modules, not view changes.
 * Pure types, no DOM, network or storage.
 */
export type SlotKind = 'regular' | 'surge';
export type SlotState = 'open' | 'full' | 'ended';
export type PatrolSource = 'sample' | 'map';

export interface Route {
  id: string;
  name: string;
  /** Ordered building IDs from the spec 2 extract or hotspot match IDs. */
  placeIds: string[];
  /** A missing source counts as sample (spec 3 R33). */
  source: PatrolSource;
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
  source: PatrolSource;
  /** Left for spec 4. */
  createdBy?: string;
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
  | { status: 'full' | 'ended' | 'unknown-slot' | 'storage-failed' }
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
