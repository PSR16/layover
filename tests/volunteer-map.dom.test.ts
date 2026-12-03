// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { createFakeLeaflet } from './helpers/fake-leaflet.ts';
import { mountOrg } from './helpers/org-gaps.ts';
import { tap } from './helpers/org-slots.ts';
import { EVENING, TONIGHT } from './helpers/routes-section.ts';
import { createSampleSlotSource, loadSlots } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
/*
 * Spec 7 Task 3 (R8 to R16, R25, R25a, R37): the auto-loading route map on the volunteer view.
 * The fake Leaflet records what the map asked for. Nothing here touches the network.
 */
let org: HTMLElement;
let volunteer: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="org"></main><main id="volunteer"></main>';
  org = document.querySelector('#org') as HTMLElement;
  volunteer = document.querySelector('#volunteer') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
type Loader = () => Promise<never>;
async function open(
  options: { loader?: Loader; loadSlots?: never; fake?: ReturnType<typeof createFakeLeaflet> } = {},
) {
  const fake = options.fake ?? createFakeLeaflet();
  current = fake;
  const mounted = await mountOrg(org, options.loadSlots ? { loadSlots: options.loadSlots } : {});
  stops.push(mounted.stop);
  mounted.context.personStore?.save('Ann', false);
  mounted.context.loadLeafletModule = options.loader ?? (async () => fake.leaflet as never);
  stops.push(renderVolunteerView(volunteer, mounted.context));
  await settle();
  await settle();
  return { ...mounted, fake };
}
// The fake Leaflet keeps the pin buttons it was given; a real map would attach them to the page.
let current = createFakeLeaflet();
const pins = () => current.calls.markers.map((marker) => marker.button as HTMLButtonElement);
const rows = () => [...volunteer.querySelectorAll<HTMLElement>('.route-row')];
const activePaths = (fake: ReturnType<typeof createFakeLeaflet>) =>
  fake.calls.paths.filter((path) => !path.removed);
const LEVEL_PIN = /^(Low|Elevated|High)( · (\d+ open|Full|Claimed))?$/;
describe('pins', () => {
  it('shows one text-labelled pin button per route with an accessible name', async () => {
    await open();
    expect(pins()).toHaveLength(rows().length);
    expect(pins().length).toBeGreaterThan(0);
    for (const pin of pins()) {
      expect(pin.tagName).toBe('BUTTON');
      expect(pin.textContent).toMatch(LEVEL_PIN);
      expect(pin.getAttribute('aria-label')).toMatch(/, (low|elevated|high) risk/);
    }
    const names = pins().map((pin) => pin.getAttribute('aria-label'));
    expect(names.some((name) => name?.startsWith('Lakefront south'))).toBe(true);
  });
  it('selects the first route by default and marks it in the list', async () => {
    const { fake } = await open();
    const selected = pins().filter((pin) => pin.classList.contains('map-marker-selected'));
    expect(selected).toHaveLength(1);
    expect(selected[0].getAttribute('aria-pressed')).toBe('true');
    expect(pins()[0]).toBe(selected[0]);
    expect(rows().filter((row) => row.classList.contains('route-row-selected'))).toEqual([
      rows()[0],
    ]);
    expect(activePaths(fake)).toHaveLength(1);
    expect(activePaths(fake)[0].points).toHaveLength(3);
  });
  it('moves the selection, path and row marker when another pin is pressed', async () => {
    const { fake } = await open();
    const firstPath = activePaths(fake)[0];
    const fitsBefore = fake.calls.fitBounds.length;
    await tap(pins()[1]);
    expect(pins()[1].classList.contains('map-marker-selected')).toBe(true);
    expect(pins()[0].classList.contains('map-marker-selected')).toBe(false);
    expect(rows()[1].classList.contains('route-row-selected')).toBe(true);
    expect(rows()[0].classList.contains('route-row-selected')).toBe(false);
    expect(firstPath.removed).toBe(true);
    expect(activePaths(fake)).toHaveLength(1);
    expect(activePaths(fake)[0]).not.toBe(firstPath);
    expect(fake.calls.fitBounds.length).toBeGreaterThan(fitsBefore);
  });
  it('selects the pin when a route row is pressed', async () => {
    await open();
    await tap(rows()[2].querySelector('.route-select'));
    expect(pins()[2].classList.contains('map-marker-selected')).toBe(true);
    expect(rows()[2].classList.contains('route-row-selected')).toBe(true);
  });
  it('keeps the selection and the view when a redraw happens', async () => {
    const { fake } = await open();
    await tap(pins()[1]);
    const fits = fake.calls.fitBounds.length;
    await tap(rows()[1].querySelector('.route-places-button'));
    expect(pins()[1].classList.contains('map-marker-selected')).toBe(true);
    expect(fake.calls.fitBounds).toHaveLength(fits);
  });
});
describe('map settings', () => {
  it('uses public OpenStreetMap tiles with attribution, a dark filter and fits the pins', async () => {
    const { fake } = await open();
    expect(fake.calls.tileUrl).toContain('tile.openstreetmap.org');
    expect(String(fake.calls.tileOptions?.attribution)).toContain('OpenStreetMap');
    const canvas = volunteer.querySelector<HTMLElement>('.route-map-canvas');
    expect(canvas?.style.getPropertyValue('--tile-filter')).toContain('invert(1)');
    expect(fake.calls.fitBounds.length).toBeGreaterThan(0);
    expect(volunteer.textContent).toContain('OpenStreetMap contributors');
  });
  it('does not animate under reduced motion', async () => {
    const original = window.matchMedia;
    window.matchMedia = (() => ({ matches: true })) as never;
    try {
      const { fake } = await open();
      await tap(pins()[1]);
      expect(fake.calls.mapOptions?.zoomAnimation).toBe(false);
      for (const call of fake.calls.fitBounds as [unknown, { animate: boolean }][]) {
        expect(call[1].animate).toBe(false);
      }
    } finally {
      window.matchMedia = original;
    }
  });
  it('puts the map between the night bar and the routes', async () => {
    await open();
    const labels = [...volunteer.querySelectorAll('section')].map((section) =>
      section.getAttribute('aria-label'),
    );
    expect(labels.slice(0, 3)).toEqual(['Tonight', 'Route map', 'Routes']);
  });
});
describe('failure states', () => {
  it('says what to do when the map code fails, and the list and claiming still work', async () => {
    await open({ loader: () => Promise.reject(new Error('chunk')) });
    const line = volunteer.querySelector('.map-failure') as HTMLElement;
    expect(line.hidden).toBe(false);
    expect(line.textContent).toContain('Could not load the map. The list still works.');
    expect(line.querySelector('button')?.textContent).toBe('Retry');
    expect(rows().length).toBeGreaterThan(0);
    expect(pins()).toHaveLength(0);
    await tap(volunteer.querySelector('.claim-button'));
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
  });
  it('draws the map after Retry when the code loads the second time', async () => {
    const fake = createFakeLeaflet();
    let attempts = 0;
    await open({
      fake,
      loader: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('offline');
        return fake.leaflet as never;
      },
    });
    expect(pins()).toHaveLength(0);
    await tap(volunteer.querySelector('.map-retry'));
    expect(pins()).toHaveLength(rows().length);
    expect((volunteer.querySelector('.map-failure') as HTMLElement).hidden).toBe(true);
  });
  it('shows a quiet line after three tile errors and keeps the pins', async () => {
    const { fake } = await open();
    const line = volunteer.querySelector('.map-tile-line') as HTMLElement;
    fake.calls.tileHandlers.tileerror();
    fake.calls.tileHandlers.tileerror();
    expect(line.hidden).toBe(true);
    fake.calls.tileHandlers.tileerror();
    expect(line.hidden).toBe(false);
    expect(line.textContent).toBe('Map tiles did not load. Pins and routes still work.');
    expect(pins()).toHaveLength(rows().length);
  });
  it('shows no pins and the empty status when there are no routes', async () => {
    await open({
      loadSlots: (async () => ({
        routes: [],
        slots: [],
        loaded: ['x'],
        failed: [],
        dropped: 0,
      })) as never,
    });
    expect(pins()).toHaveLength(0);
    expect((volunteer.querySelector('.map-failure') as HTMLElement).hidden).toBe(true);
    expect(volunteer.querySelector('.route-map-canvas')).not.toBeNull();
  });
  it('does not make a claim wait for a map that never loads', async () => {
    await open({ loader: () => new Promise<never>(() => undefined) });
    await tap(volunteer.querySelector('.claim-button'));
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
  });
});
describe('replay night, hostile names and cleanup', () => {
  it('shows level words only on a replay night', async () => {
    const mounted = await open();
    mounted.context.store.set({ nightId: findReplayNight('news-2023-10-04').id });
    await settle();
    await settle();
    expect(pins().length).toBeGreaterThan(0);
    for (const pin of pins()) expect(pin.textContent).toMatch(/^(Low|Elevated|High)$/);
  });
  it('shows level words only on a replay night even if a source returns slots for it', async () => {
    const sample = createSampleSlotSource(() => EVENING, CHICAGO);
    const anyNight = async () => loadSlots(TONIGHT, [sample]);
    const mounted = await open({ loadSlots: anyNight as never });
    mounted.context.store.set({ nightId: findReplayNight('news-2023-10-04').id });
    await settle();
    await settle();
    expect(pins().length).toBeGreaterThan(0);
    for (const pin of pins()) expect(pin.textContent).toMatch(/^(Low|Elevated|High)$/);
  });
  it('shows level words only when some slot sources failed', async () => {
    const sample = createSampleSlotSource(() => EVENING, CHICAGO);
    const broken = { id: 'coordinator', load: () => Promise.reject(new Error('down')) };
    await open({ loadSlots: ((nightOf: string) => loadSlots(nightOf, [sample, broken])) as never });
    expect(volunteer.querySelectorAll('.claim-button').length).toBeGreaterThan(0);
    expect(pins().length).toBeGreaterThan(0);
    for (const pin of pins()) expect(pin.textContent).toMatch(/^(Low|Elevated|High)$/);
  });
  it('treats a hostile route name as text', async () => {
    const hostile = '<img src=x onerror="window.pwned=1">';
    const loadSlots = async () => ({
      routes: [{ id: 'bad', name: hostile, placeIds: ['p'], source: 'sample' }],
      slots: [],
      loaded: ['x'],
      failed: [],
      dropped: 0,
    });
    await open({ loadSlots: loadSlots as never });
    expect(volunteer.querySelector('img, script')).toBeNull();
    expect(JSON.stringify(volunteer.innerHTML)).not.toContain('<img');
  });
  it('removes the map and stops following the selection on cleanup', async () => {
    const { fake } = await open();
    for (const stop of stops.splice(1)) stop();
    expect(fake.calls.removed).toBe(true);
    const drawn = fake.calls.paths.length;
    rows()[1].click();
    expect(fake.calls.paths).toHaveLength(drawn);
    expect(rows()[1].classList.contains('route-row-selected')).toBe(false);
  });
});
