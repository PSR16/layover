// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { stripSafetyLine } from '../src/lib/safety-line.ts';
import { mountOrg, queries, type Options } from './helpers/org-gaps.ts';
import { settle } from './helpers/app-context.ts';
import { TONIGHT } from './helpers/routes-section.ts';

let container: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  container = document.querySelector('#app') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
  vi.unstubAllGlobals();
});
async function mount(options?: Options) {
  const mounted = await mountOrg(container, options);
  stops.push(mounted.stop);
  return mounted;
}
const { rows } = queries(document.body);
describe('org view layout (R1, R3)', () => {
  it('shows the night panel, the demo line once, coverage gaps, then the places', async () => {
    await mount();
    const labels = [...container.querySelectorAll('section')].map((node) =>
      node.getAttribute('aria-label'),
    );
    expect(labels).toEqual(['Tonight', 'Coverage gaps', 'Places']);
    const lines = [...container.querySelectorAll('.demo-line')];
    expect(lines).toHaveLength(1);
    expect(lines[0].textContent).toBe(
      'Demo: this device is both coordinator and volunteer. Slots and claims are saved on this device.',
    );
    const order = [...container.children].map((node) => node.className || node.tagName);
    expect(order.indexOf('demo-line')).toBe(1);
  });
  it('has at most one amber primary button in the whole view', async () => {
    await mount({ sampleRoutes: ['museum-campus'] });
    expect(container.querySelectorAll('button.primary').length).toBeLessThanOrEqual(1);
    expect(container.querySelectorAll('.gap-add.primary')).toHaveLength(1);
    expect(container.querySelectorAll('.gap-add')).toHaveLength(2);
  });
});

describe('gap rows (R13, R14)', () => {
  it('shows one board row per route with window, name, level word and a plain sentence', async () => {
    await mount();
    expect(rows()).toHaveLength(3);
    for (const row of rows()) {
      expect(row.querySelector('.gap-window')?.textContent).toMatch(/\d{1,2}:\d{2}/);
      expect(row.querySelector('.gap-route')?.textContent).toBeTruthy();
      expect(row.querySelector('.risk-badge')?.textContent).toMatch(/^(Low|Elevated|High)$/);
      expect(row.querySelector('.gap-sentence')?.textContent).toBe('No volunteer');
    }
  });
  it('orders rows by level, never lower in risk than the one below', async () => {
    await mount();
    const rank: Record<string, number> = { Low: 0, Elevated: 1, High: 2 };
    const levels = rows().map(
      (row) => rank[row.querySelector('.risk-badge')?.textContent ?? ''] ?? -1,
    );
    expect(levels).toEqual([...levels].sort((first, second) => second - first));
  });
  it('offers Add slot only on rows with no slot posted, named by route and window', async () => {
    await mount({ sampleRoutes: ['museum-campus'] });
    const withButton = rows().filter((row) => row.querySelector('button'));
    expect(withButton).toHaveLength(2);
    for (const row of withButton) {
      expect(row.querySelector('.gap-sentence')?.textContent).toBe('No slot posted');
      expect(row.querySelector('button')?.getAttribute('aria-label')).toMatch(/^Add slot: .+, \d/);
    }
    expect(
      rows()
        .find((row) => row.dataset.routeId === 'museum-campus')
        ?.querySelector('button'),
    ).toBeNull();
  });
  it('labels the sample data once, and uses only staffing numbers and times', async () => {
    await mount();
    const section = container.querySelector('[aria-label="Coverage gaps"]') as HTMLElement;
    const labels = [...section.querySelectorAll('.badge')].filter(
      (badge) => badge.textContent === 'Sample data',
    );
    expect(labels).toHaveLength(1);
    const text = section.textContent ?? '';
    expect(stripSafetyLine(text)).not.toMatch(/touch|handle|pick up|catch|transport|\d birds/i);
    expect(text).not.toMatch(/death|casualt/i);
  });
});

describe('add slot (R14, R15)', () => {
  it('posts a slot in the gap and the row disappears without a reload', async () => {
    const { slotStore } = await mount({ sampleRoutes: ['museum-campus'] });
    const before = rows().length;
    (container.querySelector('.gap-add') as HTMLButtonElement).click();
    await settle();
    await settle();
    expect(await slotStore.list(TONIGHT)).toHaveLength(1);
    const posted = (await slotStore.list(TONIGHT))[0];
    expect(posted.source).toBe('coordinator');
    expect(posted.needed).toBe(2);
    expect(rows()).toHaveLength(before);
    expect(container.querySelector('.live-region')?.textContent).toMatch(/^Posted slot for .+, \d/);
    const kinds = rows().map((row) => row.dataset.gapKind);
    expect(kinds.filter((kind) => kind === 'no-slot')).toHaveLength(1);
  });
  it('says why a slot was refused, on the row, and keeps the row', async () => {
    const { slotStore } = await mount({ sampleRoutes: ['museum-campus'] });
    slotStore.create = async () => ({ status: 'duplicate' });
    (container.querySelector('.gap-add') as HTMLButtonElement).click();
    await settle();
    expect(container.querySelector('.gap-notice')?.textContent).toBe(
      'This slot is already posted.',
    );
    expect(container.querySelectorAll('.gap-add')).toHaveLength(2);
  });
});
