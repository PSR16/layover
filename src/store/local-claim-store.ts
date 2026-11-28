/**
 * Claim stores that keep claims on this device only (spec 3 R18 to R21). `LocalClaimStore` saves
 * to `localStorage` under a versioned key and validates everything it reads. When storage is
 * blocked or full it keeps the claims in memory for the session and `isPersistent()` turns false
 * so the view can say so (R19). It listens for the `storage` event so another tab's change
 * reaches subscribers (R20). `createMemoryClaimStore` is the same rules over an array. No network.
 */
import { parseClaims, serializeClaims } from '../lib/claim-serialize.ts';
import type { Claim } from '../lib/patrol-types.ts';
import {
  createClaimStoreCore,
  type ClaimBackend,
  type ClaimStoreCore,
  type ClaimStoreOptions,
} from './claim-store-core.ts';

export const CLAIMS_STORAGE_KEY = 'layover.claims.v1';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** The part of `window` the store uses, so tests can pass a fake. */
export interface StorageEventTarget {
  addEventListener(type: 'storage', listener: (event: StorageEvent) => void): void;
  removeEventListener(type: 'storage', listener: (event: StorageEvent) => void): void;
}

export interface LocalClaimStoreOptions extends ClaimStoreOptions {
  /** Defaults to `localStorage`. Null means storage is not available. */
  storage?: StorageLike | null;
  /** Defaults to `window`. Null turns tab sync off. */
  eventTarget?: StorageEventTarget | null;
}

export type LocalClaimStore = ClaimStoreCore;

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function defaultEventTarget(): StorageEventTarget | null {
  return (globalThis as { addEventListener?: unknown }).addEventListener
    ? (globalThis as unknown as StorageEventTarget)
    : null;
}

function createStorageBackend(storage: StorageLike | null): ClaimBackend {
  let memory: Claim[] = [];
  let persistent = storage !== null;

  function save(claims: readonly Claim[]): void {
    if (!storage || !persistent) return;
    try {
      storage.setItem(CLAIMS_STORAGE_KEY, serializeClaims(claims));
    } catch {
      persistent = false;
    }
  }

  return {
    read() {
      if (storage && persistent) {
        try {
          const parsed = parseClaims(storage.getItem(CLAIMS_STORAGE_KEY));
          memory = parsed.claims;
          if (parsed.damaged) save(memory);
          return { claims: [...memory], damaged: parsed.damaged };
        } catch {
          persistent = false;
        }
      }
      return { claims: [...memory], damaged: false };
    },
    write(claims) {
      memory = [...claims];
      save(memory);
    },
    isPersistent: () => persistent,
  };
}

export function createLocalClaimStore(options: LocalClaimStoreOptions = {}): LocalClaimStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const target = options.eventTarget === undefined ? defaultEventTarget() : options.eventTarget;
  const core = createClaimStoreCore(createStorageBackend(storage), options);
  let subscribers = 0;
  const onStorage = (event: StorageEvent): void => {
    if (event.key === CLAIMS_STORAGE_KEY || event.key === null) core.notifyExternalChange();
  };
  return {
    ...core,
    subscribe(listener) {
      const unsubscribe = core.subscribe(listener);
      subscribers += 1;
      if (subscribers === 1) target?.addEventListener('storage', onStorage);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        unsubscribe();
        subscribers -= 1;
        if (subscribers === 0) target?.removeEventListener('storage', onStorage);
      };
    },
  };
}

export function createMemoryClaimStore(options: ClaimStoreOptions = {}): ClaimStoreCore {
  let claims: Claim[] = [];
  const backend: ClaimBackend = {
    read: () => ({ claims: [...claims], damaged: false }),
    write(next) {
      claims = [...next];
    },
    isPersistent: () => false,
  };
  return createClaimStoreCore(backend, options);
}
