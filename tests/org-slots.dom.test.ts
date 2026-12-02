// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { HOSTILE, mountOrg, person } from './helpers/org-gaps.ts';
import { settle } from './helpers/app-context.ts';
import { AFTER_DAWN, EVENING } from './helpers/routes-section.ts';
import { NIGHT, field, post, routeOf, tap } from './helpers/org-slots.ts';

let container: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  container = document.querySelector('#app') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
async function mount(options?: Options) {
  const mounted = await mountOrg(container, options);
  stops.push(mounted.stop);
  return mounted;
}
const ONLY_MUSEUM = { sampleRoutes: ['museum-campus'] };

describe('selection, ended slots and names (R20)', () => {
  it('lets only one slot be selected at a time', async () => {
    const { slotStore } = await mount(ONLY_MUSEUM);
    const first = await post(slotStore as never, 'lakefront-south', EVENING);
    const second = await post(slotStore as never, 'lakefront-south', EVENING, {
      startClock: '06:30',
      endClock: '07:00',
    });
    const edit = (id: string) =>
      container.querySelector(`.org-slot[data-slot-id="${id}"] .slot-control`) as HTMLElement;
    await tap(edit(first.id));
    await tap(edit(second.id));
    expect(container.querySelectorAll('form.slot-editor')).toHaveLength(1);
    expect(
      container.querySelector(`.org-slot[data-slot-id="${second.id}"] form.slot-editor`),
    ).not.toBeNull();
    expect(edit(first.id).textContent).toBe('Edit slot');
  });

  it('shows an ended slot as Ended with no controls', async () => {
    const { slotStore, clock, claimStore } = await mount(ONLY_MUSEUM);
    const slot = await post(slotStore as never, 'lakefront-south', EVENING);
    clock.now = AFTER_DAWN;
    await claimStore.release('none', 'nobody');
    slotStore.subscribe(() => undefined);
    (slotStore as unknown as { notifyExternalChange: () => void }).notifyExternalChange();
    await settle();
    await settle();
    const line = container.querySelector(`.org-slot[data-slot-id="${slot.id}"]`) as HTMLElement;
    expect(line.querySelector('.slot-state')?.textContent).toBe('Ended');
    expect(line.querySelector('button')).toBeNull();
    expect(container.querySelector('.route-add')).toBeNull();
  });

  it('names a regular slot and an extra patrol with the same window apart', async () => {
    await mount();
    const names = [...container.querySelectorAll('.org-slot .slot-control')].map((control) =>
      control.getAttribute('aria-label'),
    );
    expect(names.some((name) => name?.includes('extra patrol'))).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });

  it('gives every repeated control its own accessible name', async () => {
    const { slotStore } = await mount(ONLY_MUSEUM);
    await post(slotStore as never, 'lakefront-south', EVENING);
    await post(slotStore as never, 'lakefront-south', EVENING, {
      startClock: '06:30',
      endClock: '07:00',
    });
    const names = [...container.querySelectorAll('button')].map(
      (control) => control.getAttribute('aria-label') ?? control.textContent,
    );
    expect(new Set(names).size).toBe(names.length);
    expect(names.filter((name) => name?.startsWith('Edit slot: '))).toHaveLength(3);
  });
});

describe('live update, text and the volunteer view (R7, R15)', () => {
  it('follows slot and claim changes made elsewhere', async () => {
    const { slotStore, claimStore } = await mount(ONLY_MUSEUM);
    const slot = await post(slotStore as never, 'lakefront-south', EVENING);
    const known = (await slotStore.list(NIGHT))[0];
    await claimStore.claim(known, person, EVENING);
    await settle();
    await settle();
    expect(container.querySelector(`.org-slot[data-slot-id="${slot.id}"]`)?.textContent).toContain(
      '1 of 2 filled',
    );
  });

  it('shows a posted slot in the volunteer view on the same device', async () => {
    const { context, slotStore } = await mount(ONLY_MUSEUM);
    const second = document.createElement('div');
    document.body.append(second);
    stops.push(renderVolunteerView(second, context));
    await settle();
    await settle();
    const slot = await post(slotStore as never, 'lakefront-south', EVENING);
    expect(second.querySelector(`.slot-line[data-slot-id="${slot.id}"]`)).not.toBeNull();
    await slotStore.cancel(slot.id, EVENING);
    await settle();
    await settle();
    expect(second.querySelector(`.slot-line[data-slot-id="${slot.id}"] .claim-button`)).toBeNull();
  });

  it('sets hostile route names as text', async () => {
    const hostile = {
      routes: [{ id: 'bad', name: HOSTILE, placeIds: [], source: 'sample' }],
      slots: [],
      loaded: [{ id: 'sample', savedOn: '2026-11-26' }],
      failed: [],
      dropped: 0,
    };
    await mount({ loadSlots: async () => hostile });
    const route = routeOf(container, 'bad');
    expect(route.querySelector('.route-name')?.textContent).toBe(HOSTILE);
    expect(container.querySelector('img, script')).toBeNull();
    await tap(route.querySelector('.route-add'));
    expect(document.querySelector('.slot-editor legend')?.textContent).toContain(HOSTILE);
    expect(container.querySelector('img, script')).toBeNull();
  });
});

describe('keyboard, cleanup and replay nights', () => {
  it('orders the form fields before the buttons and closes on Escape with focus back', async () => {
    await mount(ONLY_MUSEUM);
    const add = routeOf(container, 'lakefront-south').querySelector('.route-add') as HTMLElement;
    await tap(add);
    const order = [
      ...container.querySelectorAll('form.slot-editor input, form.slot-editor button'),
    ];
    expect(order.map((node) => node.id || node.textContent)).toEqual([
      'slot-editor-start',
      'slot-editor-end',
      'slot-editor-needed',
      'Post slot',
      'Close',
    ]);
    field(container, 'start').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await settle();
    expect(container.querySelector('form.slot-editor')).toBeNull();
    expect((document.activeElement as HTMLElement).className).toBe('route-add');
  });

  it('labels every field with a real label', async () => {
    await mount(ONLY_MUSEUM);
    await tap(routeOf(container, 'lakefront-south').querySelector('.route-add'));
    const labels = [...container.querySelectorAll('form.slot-editor label')].map(
      (label) => label.textContent,
    );
    expect(labels).toEqual(['Start', 'End', 'People needed']);
    for (const name of ['start', 'end', 'needed'] as const) {
      expect(container.querySelector(`label[for="slot-editor-${name}"]`)).not.toBeNull();
    }
  });

  it('stops listening to the stores once the view is stopped', async () => {
    const { slotStore, stop } = await mount(ONLY_MUSEUM);
    stop();
    container.innerHTML = '<p id="marker">kept</p>';
    await post(slotStore as never, 'lakefront-south', EVENING);
    expect(container.innerHTML).toBe('<p id="marker">kept</p>');
  });

  it('shows the ranking and no slot controls on a replay night', async () => {
    await mount();
    const select = container.querySelector('select') as HTMLSelectElement;
    select.value = findReplayNight('news-2023-10-04').id;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    await settle();
    await settle();
    const section = container.querySelector('[aria-label="Routes"]') as HTMLElement;
    expect(section.querySelector('.badge[data-tone="replay"]')?.textContent).toBe('Replay night');
    expect(section.querySelector('.board-status')?.textContent).toBe(
      'Slots are offered for tonight only.',
    );
    expect(section.querySelector('button')).toBeNull();
    expect(section.querySelectorAll('.org-route').length).toBeGreaterThan(0);
  });
});
