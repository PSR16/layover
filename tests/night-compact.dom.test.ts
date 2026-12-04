// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { mountNightSection } from '../src/views/night-section.ts';
import { fakeContext, fakeLoaders, settle } from './helpers/app-context.ts';
import { fakeLeafletLoader } from './helpers/fake-leaflet.ts';
/*
 * Spec 7 Task 2 (R34): the compact night bar. The risk word, the date and the first reason stay
 * in the bar; the rest sits inside one "Night details" control. The org view keeps the full panel.
 */
let container: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<section id="slot"></section>';
  container = document.querySelector('#slot') as HTMLElement;
});
async function mount(loaders = fakeLoaders(), compact = true) {
  const context = fakeContext(loaders);
  const stop = mountNightSection(container, { ...context, idPrefix: 'bar', compact });
  await settle();
  return { context, stop };
}
const text = (selector: string) => container.querySelector(selector)?.textContent ?? '';
const change = async (id: string, value: string) => {
  const select = container.querySelector(`#${id}`) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new window.Event('change'));
  await settle();
};
describe('night details popover (spec 7 Task 13)', () => {
  it('closes on Escape and returns focus to its button, and on a press outside', async () => {
    const { stop } = await mount();
    const details = container.querySelector('details') as HTMLDetailsElement;
    const summary = details.querySelector('summary') as HTMLElement;
    details.open = true;
    const inside = details.querySelector('select') as HTMLElement;
    inside.focus();
    inside.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(details.open).toBe(false);
    expect(document.activeElement).toBe(summary);
    details.open = true;
    document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    expect(details.open).toBe(false);
    stop();
    details.open = true;
    document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    expect(details.open).toBe(true);
  });
  it('keeps conditions, pickers and the credits slot inside one panel', async () => {
    await mount();
    const panel = container.querySelector('.night-details > .night-panel') as HTMLElement;
    expect(panel.querySelector('.conditions')).not.toBeNull();
    expect(panel.querySelector('#bar-select')).not.toBeNull();
    expect(panel.children).toHaveLength(5);
  });
});
describe('compact night bar', () => {
  it('shows the risk word with the date, then one reason, and one Night details control', async () => {
    await mount();
    expect(text('.night-head .risk-word')).toMatch(/^(Low|Elevated|High)$/);
    expect(text('.night-head')).toContain('Tonight, 26 Nov');
    expect(container.querySelectorAll('.night-bar .night-reason')).toHaveLength(1);
    expect(container.querySelectorAll('summary')).toHaveLength(1);
    expect(text('summary')).toBe('Night details');
    expect(container.querySelector('.board')).toBeNull();
    expect(container.querySelector('.night-bar .conditions')).toBeNull();
  });
  it('keeps conditions, labels and both pickers inside the details control', async () => {
    await mount();
    const details = container.querySelector('details') as HTMLElement;
    expect(details.querySelector('.conditions')).not.toBeNull();
    expect(details.querySelector('#bar-select')).not.toBeNull();
    expect(details.querySelector('#bar-level')).not.toBeNull();
    const labels = [...details.querySelectorAll('.badge')].map((node) => node.textContent);
    expect(labels).toContain('Sample data');
    expect(labels.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('.night-bar .badge')).toHaveLength(0);
  });
  it('shows the first reason once: the bar has it and the details list has only the rest', async () => {
    const { context } = await mount();
    context.store.set({ sampleLevel: 'heavy' });
    await settle();
    const first = text('.night-reason');
    const rest = [...container.querySelectorAll('.night-details-body .board-reasons li')].map(
      (node) => node.textContent,
    );
    expect(first.length).toBeGreaterThan(0);
    expect(rest).not.toContain(first);
  });
  it('repeats the first reason in details for short screens, outside the reason list', async () => {
    const { context } = await mount();
    context.store.set({ sampleLevel: 'heavy' });
    await settle();
    const first = text('.night-reason');
    expect(text('.night-details-body .night-reason-short')).toBe(first);
    const listed = [...container.querySelectorAll('.night-details-body .board-reasons li')];
    expect(listed.map((node) => node.textContent)).not.toContain(first);
  });
  it('shows a loading line in the bar and no stale details while weather loads', async () => {
    const context = fakeContext(fakeLoaders());
    mountNightSection(container, { ...context, idPrefix: 'bar', compact: true });
    expect(text('[role="status"]')).toBe('Loading weather...');
    expect(container.querySelector('.night-details-body')?.children).toHaveLength(0);
    await settle();
    expect(container.querySelector('[role="status"]')).toBeNull();
  });
  it('says the weather is unavailable inside details and still shows a risk word', async () => {
    const loaders = fakeLoaders();
    loaders.loadTonightWeather = async () =>
      ({
        night: '2026-11-26',
        weather: undefined,
        source: 'unavailable',
        label: 'Weather unavailable',
        notes: [],
      }) as never;
    await mount(loaders);
    expect(text('.night-head .risk-word')).toMatch(/^(Low|Elevated|High)$/);
    expect(text('details .badge, details .board-badges')).toContain('Weather unavailable');
  });
  it('shows a high night with the rough sample level', async () => {
    const { context } = await mount();
    context.store.set({ sampleLevel: 'rough' });
    await settle();
    expect(text('.night-head .risk-word')).toBe('High');
    expect(container.querySelector('.night-head .risk-word')?.className).toContain('risk-high');
  });
  it('shows a replay night with its date and no sample level picker', async () => {
    const { context } = await mount();
    await change('bar-select', 'radar-2018-05-01');
    expect(text('.night-head')).toContain('Night of 1 May');
    expect(container.querySelector('#bar-level')).toBeNull();
    expect(context.store.get().nightId).toBe('radar-2018-05-01');
  });
  it('keeps the details open and the level picker focused while the sample level changes', async () => {
    await mount();
    const details = container.querySelector('details') as HTMLDetailsElement;
    details.open = true;
    (container.querySelector('#bar-level') as HTMLElement).focus();
    const before = text('.night-head .risk-word');
    await change('bar-level', 'rough');
    expect(details.open).toBe(true);
    expect(document.activeElement?.id).toBe('bar-level');
    expect(text('.night-head .risk-word')).toBe('High');
    expect(before).not.toBe('');
  });
  it('puts the summary first in tab order after the bar, then the selects', async () => {
    await mount();
    const order = [...container.querySelectorAll('summary, select')].map(
      (node) => node.tagName + (node as HTMLElement).id,
    );
    expect(order).toEqual(['SUMMARY', 'SELECTbar-select', 'SELECTbar-level']);
  });
  it('sets hostile reason text, conditions and labels as text, not markup', async () => {
    const loaders = fakeLoaders();
    const hostile = '<img src=x onerror=alert(1)>';
    loaders.loadTonightWeather = async () =>
      ({
        night: '2026-11-26',
        weather: undefined,
        source: 'live',
        label: hostile,
        notes: [hostile],
      }) as never;
    await mount(loaders);
    expect(container.querySelector('img')).toBeNull();
  });
});
describe('changing night', () => {
  it('clears the old labels and details while the new night loads', async () => {
    const loaders = fakeLoaders();
    loaders.loadReplayWeather = () => new Promise(() => undefined) as never;
    await mount(loaders);
    await change('bar-select', 'radar-2018-05-01');
    expect(text('[role="status"]')).toBe('Loading weather...');
    expect(container.querySelectorAll('details .badge')).toHaveLength(0);
    expect(container.querySelectorAll('.night-details-body > *')).toHaveLength(0);
  });
});
describe('full panel is kept without compact', () => {
  it('shows the board, the conditions and the selector outside the details control', async () => {
    await mount(fakeLoaders(), false);
    expect(container.querySelector('.board .risk-word')).not.toBeNull();
    expect(container.querySelector('.night-bar')).toBeNull();
    expect(container.querySelector('.board .conditions')).not.toBeNull();
    expect(container.querySelector('details #bar-select')).toBeNull();
  });
});
describe('which view uses it', () => {
  async function openHash(hash: string) {
    document.body.innerHTML = '<main id="app"></main>';
    window.location.hash = '';
    const { startApp } = await import('../src/app.ts');
    const stop = startApp({
      root: document.querySelector('#app') as HTMLElement,
      browserWindow: window,
      deps: {
        loadLeafletModule: fakeLeafletLoader,
        loaders: fakeLoaders(),
        loadBuildings: async () => ({ buildings: [], loaded: [], failed: [] }),
        now: () => new Date('2026-11-27T03:00:00Z'),
      },
    });
    window.location.hash = hash;
    await settle();
    await settle();
    return stop;
  }
  it('uses the compact bar on #volunteer and the full panel on #org', async () => {
    const stopVolunteer = await openHash('#volunteer');
    expect(document.querySelector('.night-bar')).not.toBeNull();
    expect(document.querySelector('.board .conditions')).toBeNull();
    stopVolunteer();
    const stopOrg = await openHash('#org');
    expect(document.querySelector('.night-bar')).toBeNull();
    expect(document.querySelector('.board .conditions')).not.toBeNull();
    stopOrg();
  });
});
