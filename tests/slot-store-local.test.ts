import { describe, it, expect, vi } from 'vitest';
import { CHICAGO } from '../src/config/city.ts';
import { createCoordinatorSlotSource, loadSlots } from '../src/api/slot-sources.ts';
import { createSampleSlotSource } from '../src/api/slot-sources.ts';
import type { SlotDraft } from '../src/lib/patrol-types.ts';
import {
  createLocalSlotStore,
  createMemorySlotStore,
  SLOTS_STORAGE_KEY,
} from '../src/store/local-slot-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';

/** 9 pm in Chicago on 26 November 2026. Tonight is 2026-11-26 and the dawn window is ahead. */
const EVENING = new Date('2026-11-27T03:00:00Z');
const NIGHT = '2026-11-26';
const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
const draft: SlotDraft = {
  routeId: 'lakefront-south',
  startClock: '05:30',
  endClock: '06:30',
  needed: 2,
  kind: 'regular',
};

function counter(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `slot-${next}`;
  };
}

describe('LocalSlotStore saved data', () => {
  it('writes under the versioned key and keeps slots across a reload', async () => {
    const storage = createFakeStorage();
    const first = createLocalSlotStore({ location, newId: counter(), storage, eventTarget: null });
    await first.create(draft, EVENING);
    expect(SLOTS_STORAGE_KEY).toBe('layover.slots.v1');
    expect(JSON.parse(storage.data.get(SLOTS_STORAGE_KEY) ?? '')).toMatchObject({ version: 1 });
    const reloaded = createLocalSlotStore({
      location,
      newId: counter(),
      storage,
      eventTarget: null,
    });
    expect(await reloaded.list(NIGHT)).toHaveLength(1);
    expect(first.isPersistent()).toBe(true);
  });
  it.each([
    ['invalid JSON', '{{{'],
    ['a wrong version', '{"version":9,"slots":[]}'],
    ['slots that are not a list', '{"version":1,"slots":"x"}'],
  ])('starts empty and says so once for damaged data (%s)', async (_label, text) => {
    const storage = createFakeStorage();
    storage.data.set(SLOTS_STORAGE_KEY, text);
    const store = createLocalSlotStore({ location, newId: counter(), storage, eventTarget: null });
    expect(await store.list(NIGHT)).toEqual([]);
    expect(store.consumeDamageNotice()).toBe(true);
    expect(store.consumeDamageNotice()).toBe(false);
  });
  it('drops one bad entry and keeps the good one', async () => {
    const storage = createFakeStorage();
    const source = createLocalSlotStore({ location, newId: counter(), storage, eventTarget: null });
    await source.create(draft, EVENING);
    const saved = JSON.parse(storage.data.get(SLOTS_STORAGE_KEY) ?? '');
    saved.slots.push({ id: 'bad' });
    storage.data.set(SLOTS_STORAGE_KEY, JSON.stringify(saved));
    const store = createLocalSlotStore({ location, newId: counter(), storage, eventTarget: null });
    expect(await store.list(NIGHT)).toHaveLength(1);
    expect(store.consumeDamageNotice()).toBe(true);
  });
  it('keeps working in memory when writes are blocked and says it is not saved', async () => {
    const storage = createFakeStorage();
    storage.failWrites = true;
    const store = createLocalSlotStore({ location, newId: counter(), storage, eventTarget: null });
    expect(await store.create(draft, EVENING)).toMatchObject({ status: 'saved' });
    expect(store.isPersistent()).toBe(false);
    expect(await store.list(NIGHT)).toHaveLength(1);
  });
  it('keeps working when reading throws, and with no storage at all', async () => {
    const storage = createFakeStorage();
    storage.failReads = true;
    storage.getItem = () => {
      throw new Error('blocked');
    };
    const blocked = createLocalSlotStore({
      location,
      newId: counter(),
      storage,
      eventTarget: null,
    });
    expect(await blocked.create(draft, EVENING)).toMatchObject({ status: 'saved' });
    expect(blocked.isPersistent()).toBe(false);
    const none = createLocalSlotStore({
      location,
      newId: counter(),
      storage: null,
      eventTarget: null,
    });
    expect(await none.create(draft, EVENING)).toMatchObject({ status: 'saved' });
    expect(none.isPersistent()).toBe(false);
  });
  it('notifies on a storage event for its key, and only while subscribed', async () => {
    const win = createFakeWindow();
    const store = createLocalSlotStore({
      location,
      newId: counter(),
      storage: createFakeStorage(),
      eventTarget: win,
    });
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    win.fireStorage('something.else');
    expect(listener).not.toHaveBeenCalled();
    win.fireStorage(SLOTS_STORAGE_KEY);
    win.fireStorage(null);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    expect(win.listeners.size).toBe(0);
    win.fireStorage(SLOTS_STORAGE_KEY);
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it('never calls fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const store = createMemorySlotStore({ location, newId: counter() });
    await store.create(draft, EVENING);
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('coordinator slot source', () => {
  it('offers stored slots including cancelled ones', async () => {
    const store = createMemorySlotStore({ location, newId: counter() });
    await store.create(draft, EVENING);
    await store.cancel('slot-1', EVENING);
    const source = createCoordinatorSlotSource(store, () => EVENING, CHICAGO);
    const loaded = await source.load(NIGHT);
    expect(loaded.slots).toHaveLength(1);
    expect(loaded.slots[0].cancelledAt).toBeDefined();
    expect(loaded.savedOn).toBe(NIGHT);
  });
  it('wins a duplicate ID against the sample source', async () => {
    const store = createMemorySlotStore({
      location,
      newId: () => `lakefront-south:${NIGHT}`,
    });
    await store.create(draft, EVENING);
    const result = await loadSlots(NIGHT, [
      createCoordinatorSlotSource(store, () => EVENING, CHICAGO),
      createSampleSlotSource(() => EVENING, CHICAGO),
    ]);
    const merged = result.slots.filter((slot) => slot.id === `lakefront-south:${NIGHT}`);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe('coordinator');
    expect(result.slots.length).toBeGreaterThan(1);
  });
});
