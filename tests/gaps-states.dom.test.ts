// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createSampleSlotSource, loadSlots } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { allPatrolCopy } from '../src/lib/patrol-copy.ts';
import { HOSTILE, mountOrg, person, queries, slotOn, type Options } from './helpers/org-gaps.ts';
import { settle } from './helpers/app-context.ts';
import { AFTER_DAWN, EVENING, TONIGHT } from './helpers/routes-section.ts';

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
const { rows, sentences, status } = queries(document.body);
describe('states (R2, R4)', () => {
  it('shows the layout with "Loading slots." until slots arrive', async () => {
    let release: (value: unknown) => void = () => {};
    const pending = new Promise((resolve) => (release = resolve));
    await mount({ loadSlots: () => pending });
    expect(status()).toBe('Loading slots.');
    expect(container.querySelector('.gap-list')).toBeNull();
    release(await loadSlots(TONIGHT, [createSampleSlotSource(() => EVENING, CHICAGO)]));
    await settle();
    await settle();
    expect(rows()).toHaveLength(3);
  });
  it('says "No gaps tonight. Every route has someone." when every route is covered', async () => {
    const sample = await createSampleSlotSource(() => EVENING, CHICAGO).load(TONIGHT);
    const slots = sample.slots
      .filter((slot) => slot.kind === 'regular')
      .map((slot) => ({ ...slot, needed: 1 }));
    const { claimStore } = await mount({
      loadSlots: async () => ({
        routes: SAMPLE_ROUTES,
        slots,
        loaded: [{ id: 'x', savedOn: TONIGHT }],
        failed: [],
        dropped: 0,
      }),
    });
    for (const [index, slot] of slots.entries()) {
      await claimStore.claim(slot, { ...person, id: `p${index}` }, EVENING);
    }
    await settle();
    await settle();
    expect(status()).toBe('No gaps tonight. Every route has someone.');
    expect(container.querySelector('.gap-list')).toBeNull();
  });
  it('says the patrols have ended when the window passes while the view is open', async () => {
    const { claimStore, clock } = await mount();
    expect(rows()).toHaveLength(3);
    clock.now = AFTER_DAWN;
    await claimStore.claim(slotOn('museum-campus') as never, person, EVENING);
    await settle();
    await settle();
    expect(status()).toBe("Tonight's patrols have ended.");
    expect(rows()).toHaveLength(0);
  });
  it('says what failed and offers Retry, then recovers', async () => {
    let fail = true;
    const sources = [createSampleSlotSource(() => EVENING, CHICAGO)];
    await mount({
      loadSlots: async (nightOf) => {
        if (fail) throw new Error('down');
        return loadSlots(nightOf, sources);
      },
    });
    expect(status()).toBe('Could not load slots. Showing none. Retry.');
    const retry = container.querySelector('.routes-retry') as HTMLButtonElement;
    fail = false;
    retry.click();
    await settle();
    await settle();
    expect(rows()).toHaveLength(3);
    expect(container.querySelector('.routes-retry')).toBeNull();
    expect(container.querySelectorAll('.org-route')).toHaveLength(3);
  });
  it('keeps the rows on screen when a later reload fails', async () => {
    let fail = false;
    const sources = [createSampleSlotSource(() => EVENING, CHICAGO)];
    const { claimStore } = await mount({
      loadSlots: async (nightOf) => {
        if (fail) throw new Error('down');
        return loadSlots(nightOf, sources);
      },
    });
    fail = true;
    await claimStore.claim(slotOn('lakefront-south') as never, person, EVENING);
    await settle();
    await settle();
    expect(rows()).toHaveLength(3);
    expect(status()).toBe('Could not load slots. Showing the last list. Retry.');
  });
  it('shows no gaps and no slot controls on a replay night, with the label', async () => {
    await mount();
    const select = container.querySelector('select') as HTMLSelectElement;
    select.value = findReplayNight('news-2023-10-04').id;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    await settle();
    await settle();
    expect(status()).toBe('Slots are offered for tonight only.');
    expect(rows()).toHaveLength(0);
    const section = container.querySelector('[aria-label="Coverage gaps"]') as HTMLElement;
    expect(section.querySelector('button')).toBeNull();
    expect(section.textContent).toContain('Replay night');
  });
});

describe('live updates and cleanup (R15)', () => {
  it('redraws when a claim is made in the volunteer view, with no reload', async () => {
    const { claimStore } = await mount();
    expect(sentences()).toEqual(['No volunteer', 'No volunteer', 'No volunteer']);
    await claimStore.claim(slotOn('lakefront-south') as never, person, EVENING);
    await settle();
    await settle();
    const row = rows().find((entry) => entry.dataset.routeId === 'lakefront-south');
    expect(row?.querySelector('.gap-sentence')?.textContent).toBe('2 more needed');
  });
  it('shows a coordinator slot change at once', async () => {
    const { slotStore } = await mount({ sampleRoutes: ['museum-campus'] });
    expect(rows().filter((row) => row.dataset.gapKind === 'no-slot')).toHaveLength(2);
    await slotStore.create(
      {
        routeId: 'lakefront-south',
        startClock: '04:30',
        endClock: '07:30',
        needed: 1,
        kind: 'regular',
      },
      EVENING,
    );
    await settle();
    await settle();
    expect(rows().filter((row) => row.dataset.gapKind === 'no-slot')).toHaveLength(1);
  });
  it('never counts a cancelled slot as coverage', async () => {
    const { slotStore, claimStore } = await mount({ sampleRoutes: [] });
    const made = await slotStore.create(
      {
        routeId: 'museum-campus',
        startClock: '04:30',
        endClock: '07:30',
        needed: 1,
        kind: 'regular',
      },
      EVENING,
    );
    const slot = (made as { slot: never }).slot;
    await claimStore.claim(slot, person, EVENING);
    await settle();
    await settle();
    expect(rows().some((row) => row.dataset.routeId === 'museum-campus')).toBe(false);
    await slotStore.cancel((slot as { id: string }).id, EVENING);
    await settle();
    await settle();
    const row = rows().find((entry) => entry.dataset.routeId === 'museum-campus');
    expect(row?.querySelector('.gap-sentence')?.textContent).toBe('No slot posted');
  });
  it('stops listening to both stores when the view is removed, and uses no network', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const { claimStore, slotStore } = await mount();
    const spyClaims = vi.spyOn(claimStore, 'list');
    const stop = stops.pop() as () => void;
    stop();
    spyClaims.mockClear();
    await claimStore.claim(slotOn('museum-campus') as never, person, EVENING);
    await slotStore.create(
      {
        routeId: 'museum-campus',
        startClock: '04:30',
        endClock: '07:30',
        needed: 1,
        kind: 'regular',
      },
      EVENING,
    );
    await settle();
    expect(spyClaims).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('hostile text and copy', () => {
  it('renders a hostile route name as text and creates no elements', async () => {
    const hostile = { id: 'evil', name: HOSTILE, placeIds: ['nowhere'], source: 'sample' };
    await mount({
      loadSlots: async () => ({
        routes: [hostile],
        slots: [],
        loaded: [{ id: 'x', savedOn: TONIGHT }],
        failed: [],
        dropped: 0,
      }),
    });
    const section = container.querySelector('[aria-label="Coverage gaps"]') as HTMLElement;
    expect(section.querySelector('img')).toBeNull();
    expect(section.querySelector('script')).toBeNull();
    expect(section.querySelector('.gap-route')?.textContent).toBe(HOSTILE);
    expect((window as { pwned?: number }).pwned).toBeUndefined();
  });
  it('has gap sentences in the scanned copy list', () => {
    const copy = allPatrolCopy();
    for (const sentence of [
      'No slot posted',
      'No volunteer',
      '1 more needed',
      'Add slot',
      'No gaps tonight. Every route has someone.',
    ]) {
      expect(copy).toContain(sentence);
    }
  });
});
