// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createCoordinatorSlotSource,
  createSampleSlotSource,
  loadSlots,
} from '../src/api/slot-sources.ts';
import { createAppContext } from '../src/app.ts';
import { CHICAGO } from '../src/config/city.ts';
import { createMemorySlotStore } from '../src/store/local-slot-store.ts';
import { mountRoutes, EVENING, TONIGHT } from './helpers/routes-section.ts';
import { settle } from './helpers/app-context.ts';

const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
let container: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<section id="slot"></section>';
  container = document.querySelector('#slot') as HTMLElement;
});

describe('volunteer view and the slot store', () => {
  it('redraws with a coordinator slot as soon as the store changes', async () => {
    const slotStore = createMemorySlotStore({ location, newId: () => 'slot-a' });
    const sources = [
      createCoordinatorSlotSource(slotStore, () => EVENING, CHICAGO),
      createSampleSlotSource(() => EVENING, CHICAGO),
    ];
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { section } = await mountRoutes(container, {
      slotStore,
      loadSlots: (nightOf: string) => loadSlots(nightOf, sources),
    });
    const before = container.querySelectorAll('.slot-line').length;
    await slotStore.create(
      {
        routeId: 'lakefront-south',
        startClock: '05:30',
        endClock: '06:30',
        needed: 2,
        kind: 'regular',
      },
      EVENING,
    );
    await settle();
    await settle();
    expect(container.querySelectorAll('.slot-line')).toHaveLength(before + 1);
    await slotStore.cancel('slot-a', EVENING);
    await settle();
    await settle();
    expect(container.querySelectorAll('.slot-line')).toHaveLength(before);
    section.stop();
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('app context', () => {
  it('builds one slot store and passes the same instances on', () => {
    const context = createAppContext({ now: () => EVENING });
    expect(typeof context.slotStore?.create).toBe('function');
    expect(typeof context.newId).toBe('function');
    expect(context.newId?.()).not.toBe(context.newId?.());
    expect(TONIGHT).toBe('2026-11-26');
  });
  it('counts claims for edits through the shared claim store', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    });
    const context = createAppContext({ now: () => EVENING, newId: () => 'slot-z' });
    const store = context.slotStore;
    const created = await store?.create(
      {
        routeId: 'lakefront-south',
        startClock: '05:30',
        endClock: '06:30',
        needed: 2,
        kind: 'regular',
      },
      EVENING,
    );
    expect(created).toMatchObject({ status: 'saved' });
    if (created?.status !== 'saved') throw new Error('not saved');
    const person = { id: 'p1', displayName: 'Ann', trained: false };
    await context.claimStore?.claim(created.slot, person, EVENING);
    expect(await store?.update('slot-z', { endClock: '06:45' }, EVENING)).toEqual({
      status: 'has-claims',
    });
    vi.unstubAllGlobals();
  });
});
