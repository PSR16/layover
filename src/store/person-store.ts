/**
 * The one person per device (spec 3 R23, R27). Saved under a versioned `localStorage` key and
 * validated on every read. Damaged or missing data means no person yet. When storage is blocked
 * or full the person stays in memory for the session and `isPersistent()` turns false. The
 * `storage` event from another tab reaches subscribers. No network, no account.
 */
import { parsePerson, randomPersonId, serializePerson, validateName } from '../lib/person.ts';
import type { Person } from '../lib/patrol-types.ts';
import type { StorageEventTarget, StorageLike } from './local-claim-store.ts';

export const PERSON_STORAGE_KEY = 'layover.person.v1';

export type SaveResult = { saved: true; person: Person } | { saved: false; reason: string };

export interface PersonStore {
  /** The saved person, or null when none was saved or the saved data was damaged. */
  get(): Person | null;
  /** Creates the person on first save and keeps the same ID after that. */
  save(rawName: unknown, trained: boolean): SaveResult;
  isPersistent(): boolean;
  subscribe(listener: () => void): () => void;
}

export interface PersonStoreOptions {
  /** Defaults to `localStorage`. Null means storage is not available. */
  storage?: StorageLike | null;
  /** Defaults to `window`. Null turns tab sync off. */
  eventTarget?: StorageEventTarget | null;
  makeId?: () => string;
}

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

interface PersonBackend {
  read(): Person | null;
  write(person: Person): void;
  isPersistent(): boolean;
}

/** Saved copy first, memory when storage is blocked or full. */
function createBackend(storage: StorageLike | null): PersonBackend {
  let memory: Person | null = null;
  let persistent = storage !== null;
  return {
    read() {
      if (storage && persistent) {
        try {
          memory = parsePerson(storage.getItem(PERSON_STORAGE_KEY));
        } catch {
          persistent = false;
        }
      }
      return memory ? { ...memory } : null;
    },
    write(person) {
      memory = person;
      if (!storage || !persistent) return;
      try {
        storage.setItem(PERSON_STORAGE_KEY, serializePerson(person));
      } catch {
        persistent = false;
      }
    },
    isPersistent: () => persistent,
  };
}

function notifyAll(listeners: Set<() => void>): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // One failing listener must not stop the others.
    }
  }
}

export function createPersonStore(options: PersonStoreOptions = {}): PersonStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const target = options.eventTarget === undefined ? defaultEventTarget() : options.eventTarget;
  const makeId = options.makeId ?? randomPersonId;
  const backend = createBackend(storage);
  const listeners = new Set<() => void>();
  const onStorage = (event: StorageEvent): void => {
    if (event.key === PERSON_STORAGE_KEY || event.key === null) notifyAll(listeners);
  };
  return {
    get: backend.read,
    save(rawName, trained) {
      const check = validateName(rawName);
      if (!check.valid) return { saved: false, reason: check.reason };
      const person: Person = {
        id: backend.read()?.id ?? makeId(),
        displayName: check.name,
        trained,
      };
      backend.write(person);
      notifyAll(listeners);
      return { saved: true, person: { ...person } };
    },
    isPersistent: backend.isPersistent,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) target?.addEventListener('storage', onStorage);
      return () => {
        if (!listeners.delete(listener)) return;
        if (listeners.size === 0) target?.removeEventListener('storage', onStorage);
      };
    },
  };
}
