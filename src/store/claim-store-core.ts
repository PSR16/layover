/**
 * The ClaimStore behaviour shared by the memory and local stores (spec 3 R9, R15, R17, R22).
 * A backend only reads and writes the saved claims. Rules come from `applyClaim` and
 * `applyRelease`, so capacity holds for every backend. Each call is one synchronous section:
 * read, apply, read again, write. If the second read differs (another tab wrote in between),
 * the rule runs again on the fresh claims. No network.
 */
import { SAMPLE_PERSON_PREFIX } from '../data/sample-claims.ts';
import { applyClaim, applyRelease } from '../lib/claim-rules.ts';
import { serializeClaims, type ParsedClaims } from '../lib/claim-serialize.ts';
import type { Claim, ClaimResult, ClaimStore, Person, Slot } from '../lib/patrol-types.ts';

export interface ClaimBackend {
  read(): ParsedClaims;
  /** Never throws. A backend that cannot keep the data on disk keeps it in memory. */
  write(claims: Claim[]): void;
  isPersistent(): boolean;
}

export interface ClaimStoreOptions {
  /** Sample claimants merged into reads, counted for capacity and never saved (R8). */
  sampleClaims?: (nightOf: string) => Claim[];
  /** Slots whose windows are known at start, for the overlap check after a reload (R13). */
  knownSlots?: () => readonly Slot[];
}

export interface ClaimStoreCore extends ClaimStore {
  isPersistent(): boolean;
  /** True once after saved claims were found damaged, so the view says it once (R18). */
  consumeDamageNotice(): boolean;
  /** Tells subscribers that the saved claims changed somewhere else (R20). */
  notifyExternalChange(): void;
}

const MAX_ATTEMPTS = 3;

function isSaved(claim: Claim): boolean {
  return !claim.personId.startsWith(SAMPLE_PERSON_PREFIX);
}

function sameClaims(first: readonly Claim[], second: readonly Claim[]): boolean {
  return serializeClaims(first) === serializeClaims(second);
}

function hasUsableId(slot: Slot): boolean {
  return typeof slot === 'object' && slot !== null && typeof slot.id === 'string' && slot.id !== '';
}

function listClaims(context: CoreContext, nightOf: string): Claim[] {
  try {
    return [...(context.options.sampleClaims?.(nightOf) ?? []), ...readSaved(context)];
  } catch {
    return [];
  }
}

function guarded(action: () => ClaimResult): ClaimResult {
  try {
    return action();
  } catch {
    return { status: 'storage-failed' };
  }
}

interface CoreContext {
  backend: ClaimBackend;
  options: ClaimStoreOptions;
  listeners: Set<() => void>;
  seenSlots: Map<string, Slot>;
  damage: { pending: boolean };
}

function readSaved(context: CoreContext): Claim[] {
  const parsed = context.backend.read();
  const saved = parsed.claims.filter((claim) => isSaved(claim));
  if (parsed.damaged || saved.length !== parsed.claims.length) context.damage.pending = true;
  return saved;
}

function notify(context: CoreContext): void {
  for (const listener of [...context.listeners]) {
    try {
      listener();
    } catch {
      // One failing listener must not stop the others or the claim.
    }
  }
}

function slotLookup(context: CoreContext, slot: Slot): Map<string, Slot> {
  const lookup = new Map<string, Slot>();
  for (const known of context.options.knownSlots?.() ?? []) lookup.set(known.id, known);
  for (const [slotId, seen] of context.seenSlots) lookup.set(slotId, seen);
  return lookup.set(slot.id, slot);
}

function tryClaim(context: CoreContext, slot: Slot, person: Person, now: Date): ClaimResult {
  const samples = context.options.sampleClaims?.(slot.nightOf) ?? [];
  for (let attempt = 1; ; attempt += 1) {
    const saved = readSaved(context);
    const slotsById = slotLookup(context, slot);
    const outcome = applyClaim([...saved, ...samples], slot, person, { now, slotsById });
    if (outcome.result.status !== 'claimed') return outcome.result;
    const next = outcome.claims.filter((claim) => isSaved(claim));
    if (sameClaims(next, saved)) return outcome.result;
    // Re-read right before writing; if another tab wrote since, run the rules again.
    if (attempt < MAX_ATTEMPTS && !sameClaims(readSaved(context), saved)) continue;
    context.backend.write(next);
    context.seenSlots.set(slot.id, slot);
    notify(context);
    return outcome.result;
  }
}

function tryRelease(context: CoreContext, slotId: string, personId: string): ClaimResult {
  const saved = readSaved(context);
  const outcome = applyRelease(saved, slotId, personId);
  if (sameClaims(outcome.claims, saved)) return outcome.result;
  context.backend.write(outcome.claims);
  notify(context);
  return outcome.result;
}

export function createClaimStoreCore(
  backend: ClaimBackend,
  options: ClaimStoreOptions = {},
): ClaimStoreCore {
  const context: CoreContext = {
    backend,
    options,
    listeners: new Set(),
    seenSlots: new Map(),
    damage: { pending: false },
  };
  return {
    async list(nightOf) {
      return listClaims(context, nightOf);
    },
    async claim(slot, person, now) {
      if (!hasUsableId(slot)) return { status: 'unknown-slot' };
      return guarded(() => tryClaim(context, slot, person, now));
    },
    async release(slotId, personId) {
      return guarded(() => tryRelease(context, slotId, personId));
    },
    subscribe(listener) {
      context.listeners.add(listener);
      return () => {
        context.listeners.delete(listener);
      };
    },
    isPersistent: () => backend.isPersistent(),
    consumeDamageNotice() {
      const pending = context.damage.pending;
      context.damage.pending = false;
      return pending;
    },
    notifyExternalChange: () => notify(context),
  };
}
