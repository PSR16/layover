/** Fake `localStorage` and `window` for the claim store tests. No real storage, no network. */
export interface FakeStorage {
  data: Map<string, string>;
  failReads: boolean;
  failWrites: boolean;
  /** Runs once, after the next successful getItem. Simulates another tab writing in between. */
  afterNextRead: (() => void) | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createFakeStorage(): FakeStorage {
  const storage: FakeStorage = {
    data: new Map(),
    failReads: false,
    failWrites: false,
    afterNextRead: null,
    getItem(key) {
      if (storage.failReads) throw new DOMException('blocked', 'SecurityError');
      const value = storage.data.get(key) ?? null;
      const hook = storage.afterNextRead;
      storage.afterNextRead = null;
      hook?.();
      return value;
    },
    setItem(key, value) {
      if (storage.failWrites) throw new DOMException('full', 'QuotaExceededError');
      storage.data.set(key, value);
    },
  };
  return storage;
}

export function createFakeWindow() {
  const listeners = new Set<(event: StorageEvent) => void>();
  return {
    listeners,
    addEventListener(_type: 'storage', listener: (event: StorageEvent) => void) {
      listeners.add(listener);
    },
    removeEventListener(_type: 'storage', listener: (event: StorageEvent) => void) {
      listeners.delete(listener);
    },
    fireStorage(key: string | null) {
      for (const listener of [...listeners]) listener({ key } as StorageEvent);
    },
  };
}
