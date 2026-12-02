// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createSampleSlotSource, loadSlots } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { mountOrg, type Options } from './helpers/org-gaps.ts';
import { EVENING, TONIGHT } from './helpers/routes-section.ts';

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
async function mountHigh(options?: Options) {
  const mounted = await mount(options);
  await choose(mounted.context, 'heavy');
  return mounted;
}
async function choose(context: { store: { set: (patch: object) => void } }, level: string) {
  context.store.set({ sampleLevel: level });
  await settle();
  await settle();
}
const lines = () => [...container.querySelectorAll<HTMLElement>('.surge-line')];
const buttons = () => [...container.querySelectorAll<HTMLButtonElement>('.surge-post')];
const EVANSTON = 'Extra patrol for Evanston lakefront';

describe('when the line shows (R22)', () => {
  it('shows nothing on tonight at moderate or light', async () => {
    const { context } = await mount();
    expect(container.querySelector('.surge-list')).toBeNull();
    await choose(context, 'light');
    expect(container.querySelector('.surge-list')).toBeNull();
  });
  it('shows nothing on a replay night', async () => {
    const { context } = await mountHigh();
    expect(lines().length).toBeGreaterThan(0);
    await choose(context, 'heavy');
    context.store.set({ nightId: 'news-2023-10-04' });
    await settle();
    await settle();
    expect(container.querySelector('.surge-list')).toBeNull();
  });
  it('shows a line for the high route when the night is rated high, with the sample label', async () => {
    await mountHigh();
    expect(lines()).toHaveLength(1);
    const [line] = lines();
    const text = line.querySelector('.surge-text')?.textContent ?? '';
    expect(text.startsWith('Tonight is rated high. Extra patrol for Evanston lakefront, ')).toBe(
      true,
    );
    expect(text).toContain(' to ');
    expect(text.endsWith('M.')).toBe(true);
    expect(line.querySelector('[data-tone="sample"]')?.textContent).toBe('Sample data');
    expect(line.textContent).not.toMatch(/death|dead|birds|killed|at risk/i);
  });
  it('hides the line again when the level drops, without a reload', async () => {
    const { context } = await mountHigh();
    await choose(context, 'light');
    expect(container.querySelector('.surge-list')).toBeNull();
  });
  it('stays out of the way when slots are not offered, and above the gap rows', async () => {
    await mountHigh();
    const section = container.querySelector('[aria-label="Coverage gaps"]') as HTMLElement;
    const order = [...section.children[0].children].map((node) => node.className);
    expect(order.indexOf('surge-list')).toBeLessThan(order.indexOf('gap-list'));
  });
});

describe('Post extra patrol (R23)', () => {
  it('is the one amber primary, named by route, at least one native button', async () => {
    await mountHigh({ sampleRoutes: ['museum-campus'] });
    const [button] = buttons();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('aria-label')).toBe('Post extra patrol for Evanston lakefront');
    expect(button.dataset.primaryId).toBe('surge');
    expect(container.querySelectorAll('button.primary')).toHaveLength(1);
    expect(button.classList.contains('primary')).toBe(true);
  });
  it('posts a surge slot with 2 people in one tap, and the volunteer view lists it', async () => {
    const { context, slotStore } = await mountHigh();
    buttons()[0].click();
    await settle();
    await settle();
    const loaded = await context.loadSlots?.(TONIGHT);
    const surge =
      loaded?.slots.filter((slot) => slot.kind === 'surge' && slot.source === 'coordinator') ?? [];
    expect(surge).toHaveLength(1);
    expect(surge[0]).toMatchObject({
      routeId: 'evanston-lakefront',
      needed: 2,
      source: 'coordinator',
    });
    expect(await slotStore.list(TONIGHT)).toHaveLength(1);
    const volunteer = document.createElement('div');
    document.body.append(volunteer);
    stops.push(renderVolunteerView(volunteer, context));
    await settle();
    await settle();
    expect(volunteer.textContent).toContain('Extra patrol');
  });
  it('says Posted in place, drops the button, moves focus and does not repeat the suggestion', async () => {
    await mountHigh();
    buttons()[0].click();
    await settle();
    await settle();
    expect(buttons()).toHaveLength(0);
    expect(lines()).toHaveLength(1);
    const posted = container.querySelector('.surge-posted') as HTMLElement;
    expect(posted.textContent).toBe(
      'Posted. Extra patrol for Evanston lakefront is open to volunteers.',
    );
    expect(document.activeElement).toBe(posted);
    expect(container.querySelector('dialog, [role="dialog"], [role="alertdialog"]')).toBeNull();
    expect(container.querySelector('button.primary')?.classList.contains('surge-post')).not.toBe(
      true,
    );
  });
  it('ignores a second tap while the first post is in flight', async () => {
    const { slotStore } = await mountHigh();
    const button = buttons()[0];
    button.click();
    button.click();
    await settle();
    await settle();
    expect(await slotStore.list(TONIGHT)).toHaveLength(1);
  });
  it('shows the refusal under the line and keeps the button when the post fails', async () => {
    const { slotStore } = await mountHigh();
    slotStore.create = async () => ({ status: 'storage-failed' });
    buttons()[0].click();
    await settle();
    await settle();
    expect(container.querySelector('.surge-failure')?.textContent).toBe(
      'Not posted. Could not save the slot. Try again.',
    );
    expect(buttons()).toHaveLength(1);
    expect(document.activeElement).toBe(buttons()[0]);
  });
  it('brings the suggestion back when the posted slot is cancelled', async () => {
    const { slotStore } = await mountHigh();
    buttons()[0].click();
    await settle();
    await settle();
    const [slot] = await slotStore.list(TONIGHT);
    await slotStore.cancel(slot.id, EVENING);
    await settle();
    await settle();
    expect(container.querySelector('.surge-posted')).toBeNull();
    expect(lines()[0].textContent).toContain(EVANSTON);
    expect(buttons()).toHaveLength(1);
  });
  it('shows names as text, never as markup', async () => {
    await mountHigh();
    expect(container.querySelector('.surge-line img, .surge-line script')).toBeNull();
  });
});

describe('cap and cleanup', () => {
  it('shows at most 3 lines when more routes are high', async () => {
    const sample = createSampleSlotSource(() => EVENING, CHICAGO);
    const evanston = SAMPLE_ROUTES.find((route) => route.id === 'evanston-lakefront');
    const clones = [1, 2, 3, 4, 5].map((number) => ({
      ...evanston,
      id: `clone-${number}`,
      name: `Clone ${number}`,
    }));
    const load = (nightOf: string) => loadSlots(nightOf, [sample], clones);
    await mountHigh({ loadSlots: load });
    expect(lines()).toHaveLength(3);
    expect(new Set(buttons().map((button) => button.getAttribute('aria-label'))).size).toBe(3);
    expect(container.querySelectorAll('button.primary')).toHaveLength(1);
  });
  it('stops redrawing and listening after the view is stopped', async () => {
    const { slotStore, stop } = await mountHigh();
    const before = container.querySelector('.surge-list')?.outerHTML;
    stop();
    await slotStore.create(
      {
        routeId: 'evanston-lakefront',
        startClock: '05:30',
        endClock: '07:00',
        needed: 2,
        kind: 'surge',
      },
      EVENING,
    );
    await settle();
    await settle();
    expect(container.querySelector('.surge-list')?.outerHTML).toBe(before);
  });
});
