// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createCoordinatorSlotSource,
  createSampleSlotSource,
  loadSlots,
} from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
import { createLocalSlotStore, SLOTS_STORAGE_KEY } from '../src/store/local-slot-store.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';
import { mountOrg } from './helpers/org-gaps.ts';
import { EVENING, mountRoutes } from './helpers/routes-section.ts';
import { resetViews, stopViews, views } from './helpers/volunteer-both.ts';
/* Spec 4 Task 8 (R7): another tab, and listeners removed when the view stops. */
const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
beforeEach(resetViews);
afterEach(() => {
  stopViews();
  vi.unstubAllGlobals();
});
const draft = (kind: string, startClock = '05:30', endClock = '06:30') =>
  ({ routeId: 'lakefront-south', startClock, endClock, needed: 2, kind }) as never;
describe('another tab and cleanup (R7)', () => {
  function tabs() {
    const storage = createFakeStorage();
    const fakeWindow = createFakeWindow();
    const options = { location, newId: () => `tab-${Math.random()}`, storage };
    const here = createLocalSlotStore({ ...options, eventTarget: fakeWindow as never });
    const there = createLocalSlotStore({ ...options, eventTarget: null });
    const sources = [
      createCoordinatorSlotSource(here, () => EVENING, CHICAGO),
      createSampleSlotSource(() => EVENING, CHICAGO),
    ];
    const load = vi.fn((nightOf: string) => loadSlots(nightOf, sources));
    return { here, there, fakeWindow, load };
  }
  it('redraws on a storage event from another tab', async () => {
    const { here, there, fakeWindow, load } = tabs();
    const container = document.createElement('section');
    document.body.append(container);
    const { section } = await mountRoutes(container, { slotStore: here, loadSlots: load });
    const before = container.querySelectorAll('.slot-line').length;
    await there.create(draft('surge'), EVENING);
    fakeWindow.fireStorage(SLOTS_STORAGE_KEY);
    await settle();
    await settle();
    expect(container.querySelectorAll('.slot-line')).toHaveLength(before + 1);
    expect(container.textContent).toContain('Extra patrol');
    section.stop();
  });
  it('removes its listeners when the view stops', async () => {
    const { here, there, fakeWindow, load } = tabs();
    const container = document.createElement('section');
    document.body.append(container);
    const { section } = await mountRoutes(container, { slotStore: here, loadSlots: load });
    expect(fakeWindow.listeners.size).toBe(1);
    section.stop();
    expect(fakeWindow.listeners.size).toBe(0);
    const calls = load.mock.calls.length;
    await there.create(draft('regular'), EVENING);
    fakeWindow.fireStorage(SLOTS_STORAGE_KEY);
    await here.create(draft('regular', '05:00', '05:30'), EVENING);
    await settle();
    expect(load.mock.calls).toHaveLength(calls);
  });
  it('stops listening to every store when the whole view is removed', async () => {
    const mounted = await mountOrg(views.org);
    views.stops.push(mounted.stop);
    const counts = { open: 0 };
    const wrap = <T extends { subscribe: (listener: () => void) => () => void }>(store: T) => {
      const original = store.subscribe.bind(store);
      store.subscribe = (listener) => {
        counts.open += 1;
        const off = original(listener);
        return () => {
          counts.open -= 1;
          off();
        };
      };
    };
    wrap(mounted.slotStore);
    wrap(mounted.claimStore);
    wrap(mounted.context.personStore as never);
    const stop = renderVolunteerView(views.volunteer, mounted.context);
    await settle();
    expect(counts.open).toBeGreaterThanOrEqual(3);
    stop();
    expect(counts.open).toBe(0);
  });
});
