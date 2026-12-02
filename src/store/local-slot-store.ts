/**
 * Slot stores for coordinator slots on this device (spec 4 R5, R6). `LocalSlotStore` saves to
 * `localStorage` under a versioned key and validates everything it reads. When storage is blocked
 * or full it keeps the slots in memory and `isPersistent()` turns false. The `storage` event from
 * another tab reaches subscribers. `createMemorySlotStore` is the same rules over an array.
 */
import type { Slot } from '../lib/patrol-types.ts';
import { parseSlots, serializeSlots } from '../lib/slot-serialize.ts';
import type { StorageEventTarget, StorageLike } from './local-claim-store.ts';
import {
  createSlotStoreCore,
  type SlotBackend,
  type SlotStoreCore,
  type SlotStoreOptions,
} from './slot-store-core.ts';

export const SLOTS_STORAGE_KEY = 'layover.slots.v1';

export interface LocalSlotStoreOptions extends SlotStoreOptions {
  /** Defaults to `localStorage`. Null means storage is not available. */
  storage?: StorageLike | null;
  /** Defaults to `window`. Null turns tab sync off. */
  eventTarget?: StorageEventTarget | null;
}

export type LocalSlotStore = SlotStoreCore;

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

function createStorageBackend(storage: StorageLike | null): SlotBackend {
  let memory: Slot[] = [];
  let persistent = storage !== null;
  function save(slots: readonly Slot[]): void {
    if (!storage || !persistent) return;
    try {
      storage.setItem(SLOTS_STORAGE_KEY, serializeSlots(slots));
    } catch {
      persistent = false;
    }
  }
  return {
    read() {
      if (storage && persistent) {
        try {
          const parsed = parseSlots(storage.getItem(SLOTS_STORAGE_KEY));
          memory = parsed.slots;
          if (parsed.damaged) save(memory);
          return { slots: [...memory], damaged: parsed.damaged };
        } catch {
          persistent = false;
        }
      }
      return { slots: [...memory], damaged: false };
    },
    write(slots) {
      memory = [...slots];
      save(memory);
    },
    isPersistent: () => persistent,
  };
}

export function createLocalSlotStore(options: LocalSlotStoreOptions): LocalSlotStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const target = options.eventTarget === undefined ? defaultEventTarget() : options.eventTarget;
  const core = createSlotStoreCore(createStorageBackend(storage), options);
  let subscribers = 0;
  const onStorage = (event: StorageEvent): void => {
    if (event.key === SLOTS_STORAGE_KEY || event.key === null) core.notifyExternalChange();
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

export function createMemorySlotStore(options: SlotStoreOptions): SlotStoreCore {
  let slots: Slot[] = [];
  const backend: SlotBackend = {
    read: () => ({ slots: [...slots], damaged: false }),
    write(next) {
      slots = [...next];
    },
    isPersistent: () => false,
  };
  return createSlotStoreCore(backend, options);
}
