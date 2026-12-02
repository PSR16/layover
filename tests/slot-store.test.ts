import { afterEach, describe, it, expect, vi } from 'vitest';
import { CHICAGO } from '../src/config/city.ts';
import type { SlotDraft } from '../src/lib/patrol-types.ts';
import { createLocalSlotStore, createMemorySlotStore } from '../src/store/local-slot-store.ts';
import type { SlotStoreCore, SlotStoreOptions } from '../src/store/slot-store-core.ts';
import { createFakeStorage } from './helpers/fake-storage.ts';

/** 9 pm in Chicago on 26 November 2026. Tonight is 2026-11-26 and the dawn window is ahead. */
const EVENING = new Date('2026-11-27T03:00:00Z');
const AFTER_DAWN = new Date('2026-11-27T14:00:00Z');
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

type Make = (options?: Partial<SlotStoreOptions>) => SlotStoreCore;
const makers: [string, Make][] = [
  ['memory store', (options) => createMemorySlotStore({ location, newId: counter(), ...options })],
  [
    'local store',
    (options) =>
      createLocalSlotStore({
        location,
        newId: counter(),
        storage: createFakeStorage(),
        eventTarget: null,
        ...options,
      }),
  ],
];

afterEach(() => vi.restoreAllMocks());

describe.each(makers)('SlotStore shared rules: %s', (_name, make) => {
  it('creates a coordinator slot for tonight and lists it', async () => {
    const store = make({ createdBy: () => 'person-9' });
    const result = await store.create(draft, EVENING);
    expect(result).toMatchObject({
      status: 'saved',
      slot: {
        id: 'slot-1',
        nightOf: NIGHT,
        source: 'coordinator',
        createdBy: 'person-9',
        needed: 2,
        startsAt: '2026-11-27T11:30:00.000Z',
        endsAt: '2026-11-27T12:30:00.000Z',
      },
    });
    expect(await store.list(NIGHT)).toHaveLength(1);
    expect(await store.list('2026-11-27')).toEqual([]);
  });
  it('refuses an unknown route and an invalid time without saving', async () => {
    const store = make();
    expect(await store.create({ ...draft, routeId: 'nowhere' }, EVENING)).toEqual({
      status: 'not-found',
    });
    const bad = await store.create({ ...draft, endClock: '05:00' }, EVENING);
    expect(bad).toMatchObject({ status: 'invalid', field: 'end' });
    expect(await store.list(NIGHT)).toEqual([]);
  });
  it('refuses a duplicate but allows it again after the first is cancelled', async () => {
    const store = make();
    await store.create(draft, EVENING);
    expect(await store.create(draft, EVENING)).toEqual({ status: 'duplicate' });
    await store.cancel('slot-1', EVENING);
    expect(await store.create(draft, EVENING)).toMatchObject({ status: 'saved' });
  });
  it('picks a new ID when the generator repeats one, and fails when it only repeats', async () => {
    const ids = ['slot-1', 'slot-1', 'slot-2'];
    const store = make({ newId: () => ids.shift() ?? 'slot-2' });
    await store.create(draft, EVENING);
    const second = await store.create({ ...draft, startClock: '05:15' }, EVENING);
    expect(second).toMatchObject({ status: 'saved', slot: { id: 'slot-2' } });
    const stuck = make({ newId: () => 'same' });
    await stuck.create(draft, EVENING);
    expect(await stuck.create({ ...draft, startClock: '05:15' }, EVENING)).toEqual({
      status: 'storage-failed',
    });
  });
  it('raises needed freely and refuses a number below the claims', async () => {
    const store = make({ countClaims: async () => 3 });
    await store.create({ ...draft, needed: 5 }, EVENING);
    expect(await store.update('slot-1', { needed: 6 }, EVENING)).toMatchObject({
      status: 'saved',
      slot: { needed: 6 },
    });
    expect(await store.update('slot-1', { needed: 2 }, EVENING)).toMatchObject({
      status: 'invalid',
      field: 'needed',
    });
    expect((await store.list(NIGHT))[0].needed).toBe(6);
  });
  it('refuses a time change on a held slot and allows one on an empty slot', async () => {
    let held = 1;
    const store = make({ countClaims: () => held });
    await store.create(draft, EVENING);
    expect(await store.update('slot-1', { endClock: '06:45' }, EVENING)).toEqual({
      status: 'has-claims',
    });
    held = 0;
    expect(await store.update('slot-1', { endClock: '06:45' }, EVENING)).toMatchObject({
      status: 'saved',
      slot: { endsAt: '2026-11-27T12:45:00.000Z' },
    });
  });
  it('reports storage-failed when counting claims throws', async () => {
    const store = make({
      countClaims: () => {
        throw new Error('boom');
      },
    });
    await store.create(draft, EVENING);
    expect(await store.update('slot-1', { needed: 3 }, EVENING)).toEqual({
      status: 'storage-failed',
    });
  });
  it('cancels and restores, keeping the slot stored', async () => {
    const store = make();
    await store.create(draft, EVENING);
    const cancelled = await store.cancel('slot-1', EVENING);
    expect(cancelled).toMatchObject({ status: 'saved', slot: { cancelledAt: expect.any(String) } });
    expect(await store.list(NIGHT)).toHaveLength(1);
    const restored = await store.restore('slot-1', EVENING);
    expect(restored).toMatchObject({ status: 'saved' });
    expect((await store.list(NIGHT))[0].cancelledAt).toBeUndefined();
  });
  it('says not-found for an unknown slot and ended after the window', async () => {
    const store = make();
    expect(await store.cancel('missing', EVENING)).toEqual({ status: 'not-found' });
    await store.create(draft, EVENING);
    expect(await store.cancel('slot-1', AFTER_DAWN)).toEqual({ status: 'ended' });
    expect(await store.update('slot-1', { needed: 3 }, AFTER_DAWN)).toEqual({ status: 'ended' });
  });
  it('notifies on every change, stops after unsubscribe, survives a throwing listener', async () => {
    const store = make();
    const listener = vi.fn();
    store.subscribe(() => {
      throw new Error('bad listener');
    });
    const stop = store.subscribe(listener);
    await store.create(draft, EVENING);
    await store.cancel('slot-1', EVENING);
    await store.create({ ...draft, startClock: '05:15' }, EVENING);
    expect(listener).toHaveBeenCalledTimes(3);
    await store.create(draft, EVENING); // duplicate of the cancelled one is allowed, so it saves
    stop();
    await store.cancel('slot-2', EVENING);
    expect(listener).toHaveBeenCalledTimes(4);
  });
  it('does not notify when nothing was saved', async () => {
    const store = make();
    const listener = vi.fn();
    store.subscribe(listener);
    await store.create({ ...draft, needed: 0 }, EVENING);
    await store.cancel('missing', EVENING);
    expect(listener).not.toHaveBeenCalled();
  });
});
