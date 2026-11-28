import { describe, it, expect, vi } from 'vitest';
import { NAME_MAX_LENGTH } from '../src/lib/person.ts';
import { createPersonStore, PERSON_STORAGE_KEY } from '../src/store/person-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';

const make = (storage = createFakeStorage(), eventTarget = createFakeWindow()) => ({
  storage,
  eventTarget,
  store: createPersonStore({ storage, eventTarget, makeId: () => 'person-fixed' }),
});

describe('PersonStore', () => {
  it('has no person until one is saved, with the flag off by default choice', () => {
    expect(make().store.get()).toBeNull();
  });

  it('keeps the person across a reload and keeps the same ID on change', () => {
    const { storage, store } = make();
    store.save('  Ann ', false);
    const reloaded = createPersonStore({ storage, eventTarget: null, makeId: () => 'other' });
    expect(reloaded.get()).toEqual({ id: 'person-fixed', displayName: 'Ann', trained: false });
    reloaded.save('Ann B', true);
    expect(store.get()).toEqual({ id: 'person-fixed', displayName: 'Ann B', trained: true });
  });

  it('saves only id, name and flag under the versioned key', () => {
    const { storage, store } = make();
    store.save('Ann', true);
    expect(JSON.parse(storage.data.get(PERSON_STORAGE_KEY) as string)).toEqual({
      version: 1,
      person: { id: 'person-fixed', displayName: 'Ann', trained: true },
    });
  });

  it('refuses invalid names and saves nothing', () => {
    const { storage, store } = make();
    for (const bad of ['', '   ', 'x'.repeat(NAME_MAX_LENGTH + 1), 'a\nb', 7, null]) {
      expect(store.save(bad, false).saved).toBe(false);
    }
    expect(storage.data.size).toBe(0);
    expect(store.get()).toBeNull();
  });

  it.each([
    ['not json', '{oops'],
    [
      'wrong version',
      JSON.stringify({ version: 2, person: { id: 'a', displayName: 'A', trained: false } }),
    ],
    ['no person', JSON.stringify({ version: 1 })],
    [
      'trained as string',
      JSON.stringify({ version: 1, person: { id: 'a', displayName: 'A', trained: 'yes' } }),
    ],
    [
      'empty name',
      JSON.stringify({ version: 1, person: { id: 'a', displayName: ' ', trained: false } }),
    ],
    [
      'long name',
      JSON.stringify({
        version: 1,
        person: { id: 'a', displayName: 'x'.repeat(41), trained: false },
      }),
    ],
    ['no id', JSON.stringify({ version: 1, person: { displayName: 'A', trained: false } })],
    ['array', '[]'],
    ['huge', 'x'.repeat(10_000)],
  ])('treats damaged saved data (%s) as no person and can replace it', (_label, raw) => {
    const { storage, store } = make();
    storage.data.set(PERSON_STORAGE_KEY, raw);
    expect(store.get()).toBeNull();
    expect(store.save('Bea', false).saved).toBe(true);
    expect(store.get()?.displayName).toBe('Bea');
  });

  it('returns a hostile name as plain text, unchanged, never parsed', () => {
    const { store } = make();
    const hostile = '<img src=x onerror=alert(1)>';
    expect(store.save(hostile, false)).toMatchObject({ saved: true });
    expect(store.get()?.displayName).toBe(hostile);
  });

  it('drops extra saved fields', () => {
    const { storage, store } = make();
    storage.data.set(
      PERSON_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        person: { id: 'a', displayName: 'A', trained: true, email: 'a@b.c' },
      }),
    );
    expect(store.get()).toEqual({ id: 'a', displayName: 'A', trained: true });
  });

  it('keeps the person in memory when writes fail, and says it is not persistent', () => {
    const { storage, store } = make();
    storage.failWrites = true;
    expect(store.save('Ann', true).saved).toBe(true);
    expect(store.isPersistent()).toBe(false);
    expect(store.get()).toEqual({ id: 'person-fixed', displayName: 'Ann', trained: true });
  });

  it('keeps working when reads are blocked', () => {
    const { storage, store } = make();
    storage.failReads = true;
    expect(store.get()).toBeNull();
    expect(store.isPersistent()).toBe(false);
    store.save('Ann', false);
    expect(store.get()?.displayName).toBe('Ann');
  });

  it('works with no storage at all', () => {
    const store = createPersonStore({ storage: null, eventTarget: null });
    expect(store.isPersistent()).toBe(false);
    expect(store.save('Ann', false).saved).toBe(true);
    expect(store.get()?.displayName).toBe('Ann');
  });

  it('notifies subscribers on save and on another tab, and stops after unsubscribe', () => {
    const { eventTarget, store } = make();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    expect(eventTarget.listeners.size).toBe(1);
    store.save('Ann', false);
    expect(listener).toHaveBeenCalledTimes(1);
    eventTarget.fireStorage(PERSON_STORAGE_KEY);
    eventTarget.fireStorage(null);
    eventTarget.fireStorage('layover.claims.v1');
    expect(listener).toHaveBeenCalledTimes(3);
    stop();
    stop();
    expect(eventTarget.listeners.size).toBe(0);
    store.save('Ann C', false);
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('a throwing subscriber does not stop the others or the save', () => {
    const { store } = make();
    const second = vi.fn();
    store.subscribe(() => {
      throw new Error('boom');
    });
    store.subscribe(second);
    expect(store.save('Ann', false).saved).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('makes no network request', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { store } = make();
    store.save('Ann', false);
    store.get();
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
