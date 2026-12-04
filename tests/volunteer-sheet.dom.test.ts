// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { createFakeLeaflet } from './helpers/fake-leaflet.ts';
import { mountOrg } from './helpers/org-gaps.ts';
import { tap } from './helpers/org-slots.ts';

/*
 * Spec 7 Task 4 (R12, R17 to R23, R29, R30): the routes sit in a bottom sheet. Pins and rows share
 * one selection, the one amber button follows it, and a new pass raises the sheet. The fake
 * Leaflet records the map; nothing here touches the network.
 */
let org: HTMLElement;
let volunteer: HTMLElement;
let stops: Array<() => void> = [];
let fake = createFakeLeaflet();
beforeEach(() => {
  document.body.innerHTML = '<main id="org"></main><main id="volunteer"></main>';
  org = document.querySelector('#org') as HTMLElement;
  volunteer = document.querySelector('#volunteer') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
async function open(options: { name?: string | null; loadSlots?: never } = {}) {
  fake = createFakeLeaflet();
  const mounted = await mountOrg(org, options.loadSlots ? { loadSlots: options.loadSlots } : {});
  stops.push(mounted.stop);
  if (options.name !== null) mounted.context.personStore?.save(options.name ?? 'Ann', false);
  mounted.context.loadLeafletModule = async () => fake.leaflet as never;
  const stop = renderVolunteerView(volunteer, mounted.context);
  stops.push(stop);
  await settle();
  await settle();
  return { ...mounted, stop };
}
const sheet = () => volunteer.querySelector('.sheet') as HTMLElement;
const handle = () => volunteer.querySelector('.sheet-handle') as HTMLButtonElement;
const height = () => sheet().dataset.height;
const pins = () => fake.calls.markers.map((marker) => marker.button as HTMLButtonElement);
const rows = () => [...volunteer.querySelectorAll<HTMLElement>('.route-row')];
const selectButton = (index: number) =>
  rows()[index].querySelector('.route-select') as HTMLButtonElement;
const amber = () => [...volunteer.querySelectorAll<HTMLElement>('button.primary')];
const amberRows = () => amber().map((button) => button.closest<HTMLElement>('.route-row'));
const selectedRows = () => rows().filter((row) => row.classList.contains('route-row-selected'));
const claimableRows = () =>
  rows()
    .filter((row) => row.querySelector('.claim-button'))
    .map((row) => rows().indexOf(row));

describe('structure', () => {
  it('holds the routes section in the sheet body, after the map, with a labelled handle', async () => {
    await open();
    const body = sheet().querySelector('.sheet-body') as HTMLElement;
    expect(body.querySelector('section[aria-label="Routes"]')).not.toBeNull();
    expect(handle().textContent).toBe('Routes');
    expect(handle().getAttribute('aria-expanded')).toBe('false');
    expect(height()).toBe('low');
    const labels = [...volunteer.children].map((child) => child.getAttribute('aria-label'));
    expect(labels.slice(0, 2)).toEqual(['Tonight', 'Route map']);
    expect(volunteer.children[2]).toBe(sheet());
  });
  it('turns each route name into a button that keeps the heading text', async () => {
    await open();
    expect(rows().length).toBeGreaterThan(1);
    for (const [index, row] of rows().entries()) {
      const heading = row.querySelector('.route-name') as HTMLElement;
      expect(heading.tagName).toBe('H3');
      expect(selectButton(index).textContent).toBe(heading.textContent);
    }
  });
  it('sets hostile route names as text', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const loadSlots = async () => ({
      routes: [{ id: 'bad', name: hostile, placeIds: ['p'], source: 'sample' }],
      slots: [],
      loaded: ['x'],
      failed: [],
      dropped: 0,
    });
    await open({ loadSlots: loadSlots as never });
    expect(volunteer.querySelector('img')).toBeNull();
    expect(selectButton(0).textContent).toBe(hostile);
  });
});

describe('selection', () => {
  it('selects the first route and marks only its row', async () => {
    await open();
    expect(selectedRows()).toEqual([rows()[0]]);
  });
  it('raises a low sheet to half when a pin is pressed, and selects that route', async () => {
    await open();
    await tap(pins()[1]);
    expect(height()).toBe('half');
    expect(handle().getAttribute('aria-expanded')).toBe('true');
    expect(selectedRows()).toEqual([rows()[1]]);
    expect(pins()[1].getAttribute('aria-pressed')).toBe('true');
  });
  it('does not lower a full sheet when a pin is pressed', async () => {
    await open();
    handle().click();
    handle().click();
    expect(height()).toBe('full');
    await tap(pins()[2]);
    expect(height()).toBe('full');
  });
  it('selects the pin when a route name is pressed, keeps the height and keeps focus', async () => {
    await open();
    handle().click();
    await tap(selectButton(2));
    expect(height()).toBe('half');
    expect(pins()[2].classList.contains('map-marker-selected')).toBe(true);
    expect(selectedRows()).toEqual([rows()[2]]);
    expect(document.activeElement).toBe(selectButton(2));
  });
  it('keeps focus on the name when the selected route is pressed again', async () => {
    await open();
    selectButton(0).focus();
    await tap(selectButton(0));
    expect(document.activeElement).toBe(selectButton(0));
  });
});

describe('where the selection starts and what a redraw does', () => {
  it('keeps a lowered sheet low when the view redraws without a new pass', async () => {
    await open();
    await tap(amber()[0]);
    expect(height()).toBe('half');
    handle().click();
    handle().click();
    expect(height()).toBe('low');
    await tap(selectButton(1));
    expect(height()).toBe('low');
  });
});
describe('the one amber button', () => {
  it('sits on the selected route and moves with the selection (Property 6)', async () => {
    await open();
    const candidates = claimableRows();
    expect(candidates.length).toBeGreaterThan(1);
    for (const index of candidates) {
      await tap(selectButton(index));
      expect(amber()).toHaveLength(1);
      expect(amberRows()[0]).toBe(rows()[index]);
    }
    await tap(pins()[candidates[0]]);
    expect(amberRows()[0]).toBe(rows()[candidates[0]]);
  });
  it('falls back to the first claimable route when the selected one has none', async () => {
    await open();
    const none = rows().findIndex((row) => !row.querySelector('.claim-button'));
    if (none === -1) return;
    await tap(selectButton(none));
    expect(amber()).toHaveLength(1);
    expect(amberRows()[0]).toBe(rows()[claimableRows()[0]]);
  });
});

describe('claiming from the sheet', () => {
  it('takes one tap on the first route with a saved name, and raises the sheet to half', async () => {
    await open();
    expect(height()).toBe('low');
    await tap(amber()[0]);
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
    expect(height()).toBe('half');
    const title = volunteer.querySelector('.boarding-pass .pass-title');
    expect(document.activeElement).toBe(title);
    expect(pins()[0].textContent).toMatch(/Claimed$/);
  });
  it('takes two taps on another route: its pin, then Claim slot', async () => {
    await open();
    await tap(pins()[claimableRows()[1]]);
    await tap(amber()[0]);
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
    expect(height()).toBe('half');
  });
  it('opens the name step in view with the field focused when no name is saved', async () => {
    await open({ name: null });
    expect(height()).toBe('low');
    await tap(amber()[0]);
    const field = volunteer.querySelector('.name-step input[type="text"]');
    expect(field).not.toBeNull();
    expect(document.activeElement).toBe(field);
    expect(height()).toBe('half');
    expect(selectedRows()[0].contains(field)).toBe(true);
  });
  it('does not raise the sheet when a button in it gets keyboard focus', async () => {
    await open();
    amber()[0].focus();
    selectButton(0).focus();
    expect(height()).toBe('low');
  });
  it('opens at half on load when a pass is already held, with the selected route in view', async () => {
    const mounted = await open();
    await tap(amber()[0]);
    mounted.stop();
    stops.pop();
    stops.push(renderVolunteerView(volunteer, mounted.context));
    await settle();
    await settle();
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(1);
    expect(height()).toBe('half');
    expect(selectedRows()).toHaveLength(1);
  });
  it('stays low on load when no pass is held', async () => {
    await open();
    expect(volunteer.querySelectorAll('.boarding-pass')).toHaveLength(0);
    expect(height()).toBe('low');
  });
  it('lowers on Escape from inside the sheet and returns focus to the handle', async () => {
    await open();
    handle().click();
    selectButton(1).focus();
    selectButton(1).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(height()).toBe('low');
    expect(document.activeElement).toBe(handle());
  });
});

describe('cleanup', () => {
  it('removes the on-screen keyboard listener when the view stops', async () => {
    const viewport = new EventTarget();
    const counts = { add: 0, remove: 0 };
    const add = viewport.addEventListener.bind(viewport);
    const remove = viewport.removeEventListener.bind(viewport);
    viewport.addEventListener = (...args: Parameters<typeof add>) => (counts.add++, add(...args));
    viewport.removeEventListener = (...args: Parameters<typeof add>) => (
      counts.remove++,
      remove(...args)
    );
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    const { stop } = await open();
    expect(counts.add).toBe(1);
    stop();
    stops.pop();
    expect(counts.remove).toBe(1);
    Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
  });
});
