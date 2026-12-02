/**
 * The demo roster (spec 4 R24, R25): demo people and their Trained flags, saved under a
 * versioned `localStorage` key. Damaged data means an empty roster. When storage is blocked the
 * roster stays in memory for the session. No network.
 */
import { DEMO_PEOPLE } from '../lib/demo-seed.ts';
import type { Person } from '../lib/patrol-types.ts';
import { parseRoster, serializeRoster } from '../lib/roster-serialize.ts';
import type { StorageEventTarget, StorageLike } from './local-claim-store.ts';

export const ROSTER_STORAGE_KEY = 'layover.roster.v1';

export interface RosterStore {
  /** The demo people now in the roster. Empty until `addDemoPeople`. */
  list(): Person[];
  /** Adds the demo people that are missing. Existing people keep their flag. */
  addDemoPeople(): Person[];
  /** False when the person is not in the roster. */
  setTrained(personId: string, trained: boolean): boolean;
  /** Removes every demo person. */
  clear(): void;
  isPersistent(): boolean;
  subscribe(listener: () => void): () => void;
}

export interface RosterStoreOptions {
  /** Defaults to `localStorage`. Null means storage is not available. */
  storage?: StorageLike | null;
  /** Defaults to `window`. Null turns tab sync off. */
  eventTarget?: StorageEventTarget | null;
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

interface RosterBackend {
  read(): Person[];
  write(people: Person[]): void;
  isPersistent(): boolean;
}

function createBackend(storage: StorageLike | null): RosterBackend {
  let memory: Person[] = [];
  let persistent = storage !== null;
  return {
    read() {
      if (storage && persistent) {
        try {
          memory = parseRoster(storage.getItem(ROSTER_STORAGE_KEY)).people;
        } catch {
          persistent = false;
        }
      }
      return memory.map((person) => ({ ...person }));
    },
    write(people) {
      memory = people.map((person) => ({ ...person }));
      if (!storage || !persistent) return;
      try {
        storage.setItem(ROSTER_STORAGE_KEY, serializeRoster(memory));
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

function subscriber(
  listeners: Set<() => void>,
  target: StorageEventTarget | null,
  onStorage: (event: StorageEvent) => void,
): RosterStore['subscribe'] {
  return (listener) => {
    listeners.add(listener);
    if (listeners.size === 1) target?.addEventListener('storage', onStorage);
    return () => {
      if (!listeners.delete(listener)) return;
      if (listeners.size === 0) target?.removeEventListener('storage', onStorage);
    };
  };
}

export function createRosterStore(options: RosterStoreOptions = {}): RosterStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const target = options.eventTarget === undefined ? defaultEventTarget() : options.eventTarget;
  const backend = createBackend(storage);
  const listeners = new Set<() => void>();
  const onStorage = (event: StorageEvent): void => {
    if (event.key === ROSTER_STORAGE_KEY || event.key === null) notifyAll(listeners);
  };
  const subscribe = subscriber(listeners, target, onStorage);
  return {
    list: backend.read,
    addDemoPeople() {
      const people = backend.read();
      const missing = DEMO_PEOPLE.filter((demo) => !people.some((kept) => kept.id === demo.id));
      if (missing.length === 0) return people;
      backend.write([...people, ...missing]);
      notifyAll(listeners);
      return backend.read();
    },
    setTrained(personId, trained) {
      const people = backend.read();
      const match = people.find((person) => person.id === personId);
      if (!match) return false;
      match.trained = trained;
      backend.write(people);
      notifyAll(listeners);
      return true;
    },
    clear() {
      backend.write([]);
      notifyAll(listeners);
    },
    isPersistent: backend.isPersistent,
    subscribe,
  };
}
