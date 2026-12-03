// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { createFakeLeaflet } from './helpers/fake-leaflet.ts';
import { mountOrg } from './helpers/org-gaps.ts';
import { tap } from './helpers/org-slots.ts';
import { EVENING } from './helpers/routes-section.ts';
import { createSampleSlotSource, loadSlots } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
/*
 * Spec 7 Task 5 (R8, R24 to R27, R35, R37): the stage and each fallback state. happy-dom has no
 * layout, so the layout itself is read from attributes here and from the CSS in
 * volunteer-stage-styles.test.ts, then checked in a real browser (see the log).
 */
let org: HTMLElement;
let volunteer: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="org"></main><main id="volunteer" class="app-main"></main>';
  org = document.querySelector('#org') as HTMLElement;
  volunteer = document.querySelector('#volunteer') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
interface Options {
  loader?: () => Promise<never>;
  loadSlots?: never;
}
async function open(options: Options = {}) {
  const fake = createFakeLeaflet();
  const mounted = await mountOrg(org, options.loadSlots ? { loadSlots: options.loadSlots } : {});
  stops.push(mounted.stop);
  mounted.context.personStore?.save('Ann', false);
  mounted.context.loadLeafletModule = options.loader ?? (async () => fake.leaflet as never);
  const stopView = renderVolunteerView(volunteer, mounted.context);
  stops.push(stopView);
  return { ...mounted, fake, stopView };
}
const rows = () => [...volunteer.querySelectorAll<HTMLElement>('.route-row')];
const stage = () => volunteer.dataset.map;
describe('stage state', () => {
  it('marks the view as a stage that is loading, then ready', async () => {
    const pending = await open({ loader: () => new Promise<never>(() => undefined) });
    expect(volunteer.classList.contains('volunteer-stage')).toBe(true);
    expect(stage()).toBe('loading');
    pending.stopView();
    await open();
    await settle();
    await settle();
    expect(stage()).toBe('ready');
  });
  it('removes the stage class and attribute when the view is left', async () => {
    const { stopView } = await open();
    await settle();
    stopView();
    expect(volunteer.classList.contains('volunteer-stage')).toBe(false);
    expect(volunteer.dataset.map).toBeUndefined();
  });
  it('keeps the night bar, the map and the sheet in that order, with Details inside the sheet', async () => {
    await open();
    await settle();
    const children = [...volunteer.children].map(
      (child) => child.getAttribute('aria-label') ?? child.className,
    );
    expect(children).toEqual(['Tonight', 'Route map', 'sheet']);
    const sheet = volunteer.querySelector('.sheet') as HTMLElement;
    expect(sheet.querySelector('section[aria-label="Details"]')).not.toBeNull();
  });
  it('resizes and frames the map again when its box changes', async () => {
    const original = window.ResizeObserver;
    let notify: () => void = () => undefined;
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    } as never;
    try {
      const { fake } = await open();
      await settle();
      await settle();
      const before = fake.calls.invalidated;
      const fits = fake.calls.fitBounds.length;
      notify();
      expect(fake.calls.invalidated).toBe(before + 1);
      expect(fake.calls.fitBounds).toHaveLength(fits + 1);
    } finally {
      window.ResizeObserver = original;
    }
  });
});
describe('map failed (R25)', () => {
  it('switches to the plain list, keeps the line, and the claim still works', async () => {
    await open({ loader: () => Promise.reject(new Error('chunk')) });
    await settle();
    await settle();
    expect(stage()).toBe('failed');
    const line = volunteer.querySelector('.map-failure') as HTMLElement;
    expect(line.hidden).toBe(false);
    expect(line.textContent).toContain('Routes are listed below. Reload the page to try again.');
    expect(rows().length).toBeGreaterThan(0);
    await tap(volunteer.querySelector('.claim-button'));
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
  });
});
describe('map never loads (R37)', () => {
  it('stays in the loading stage and a claim still completes', async () => {
    await open({ loader: () => new Promise<never>(() => undefined) });
    await settle();
    await settle();
    expect(stage()).toBe('loading');
    await tap(volunteer.querySelector('.claim-button'));
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
  });
});
describe('slot states (R24, R26, R27)', () => {
  it('keeps the map and says so when there are no routes, with Retry', async () => {
    await open({
      loadSlots: (async () => ({
        routes: [],
        slots: [],
        loaded: [],
        failed: ['sample'],
        dropped: 0,
      })) as never,
    });
    await settle();
    await settle();
    expect(stage()).toBe('ready');
    expect(volunteer.querySelector('.route-map-canvas')).not.toBeNull();
    expect((volunteer.querySelector('.route-map-canvas') as HTMLElement).hidden).toBe(false);
    expect(volunteer.textContent).toContain('Could not load slots');
    expect(
      [...volunteer.querySelectorAll('button')].some((button) => button.textContent === 'Retry'),
    ).toBe(true);
  });
  it('says some sources failed and keeps the routes that did load', async () => {
    const sample = createSampleSlotSource(() => EVENING, CHICAGO);
    const broken = { id: 'coordinator', load: () => Promise.reject(new Error('down')) };
    await open({ loadSlots: ((night: string) => loadSlots(night, [sample, broken])) as never });
    await settle();
    await settle();
    expect(volunteer.textContent).toContain('Some slots could not be loaded.');
    expect(rows().length).toBeGreaterThan(0);
    expect(stage()).toBe('ready');
  });
  it('labels a replay night and shows no counts', async () => {
    const mounted = await open();
    await settle();
    await settle();
    mounted.context.store.set({ nightId: findReplayNight('news-2023-10-04').id });
    await settle();
    await settle();
    expect(volunteer.textContent).toContain('Replay night');
    expect(volunteer.querySelectorAll('.claim-button')).toHaveLength(0);
    for (const pin of mounted.fake.calls.markers) {
      expect(pin.button.textContent).toMatch(/^(Low|Elevated|High)$/);
    }
  });
});
