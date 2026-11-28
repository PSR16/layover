// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { CHICAGO } from '../src/config/city.ts';
import { nightScoring } from '../src/lib/night-conditions.ts';
import { createMemoryClaimStore } from '../src/store/local-claim-store.ts';
import { mountRoutesSection } from '../src/views/routes-section.ts';
import {
  sampleSlots,
  mountRoutes,
  EVENING,
  AFTER_DAWN,
  TONIGHT,
} from './helpers/routes-section.ts';
import { fakeContext, settle } from './helpers/app-context.ts';
import { realBuildings } from './helpers/buildings.ts';
let container;
beforeEach(() => {
  document.body.innerHTML = '<section id="slot"></section>';
  container = document.querySelector('#slot');
});
const mount = (options) => mountRoutes(container, options);
const names = () => [...container.querySelectorAll('.route-name')].map((node) => node.textContent);
const status = () => container.querySelector('.board-status')?.textContent;
const rank = { Low: 0, Elevated: 1, High: 2 };
describe('routes section: ranked routes', () => {
  it('lists the three sample routes, never lower in risk than the one below', async () => {
    const { section } = await mount();
    expect(names()).toHaveLength(3);
    const levels = [...container.querySelectorAll('.route-row')].map(
      (row) => rank[row.querySelector('.risk-badge')?.textContent] ?? -1,
    );
    expect(levels).toEqual([...levels].sort((first, second) => second - first));
    section.stop();
  });
  it('shows the level word and at most two reasons per route', async () => {
    const { section } = await mount();
    for (const row of container.querySelectorAll('.route-row')) {
      expect(row.querySelector('.risk-badge').textContent).toMatch(/^(Low|Elevated|High)$/);
      expect(row.querySelectorAll('.board-reasons li').length).toBeLessThanOrEqual(2);
    }
    section.stop();
  });
  it('shows open slots with the window and the staffing count, and no buttons on them', async () => {
    const { section } = await mount();
    const lines = container.querySelectorAll('.slot-line');
    expect(lines).toHaveLength(4);
    expect(container.querySelector('.slot-line button')).toBeNull();
    expect(container.textContent).toContain('Extra patrol');
    expect(container.textContent).toMatch(/\d{1,2}:\d{2} (AM )?to \d{1,2}:\d{2}/);
    expect(container.textContent).toMatch(/1 of 3 filled|0 of 2 filled/);
    expect(container.textContent).not.toMatch(/claim slot/i);
    section.stop();
  });
  it('labels the data as sample once', async () => {
    const { section } = await mount();
    const labels = [...container.querySelectorAll('.badge')].filter(
      (badge) => badge.textContent === 'Sample data',
    );
    expect(labels).toHaveLength(1);
    section.stop();
  });
});
describe('routes section: states', () => {
  it('shows a loading line in place of the routes until slots arrive', async () => {
    const never = () => new Promise(() => {});
    const { section } = await mount({ loadSlots: never });
    expect(status()).toBe('Loading slots.');
    expect(names()).toHaveLength(0);
    section.stop();
  });
  it('says no slots are posted, on the section and on each route', async () => {
    const empty = async () => ({
      routes: SAMPLE_ROUTES,
      slots: [],
      loaded: [{ id: 'sample', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    });
    const { section } = await mount({ loadSlots: empty });
    expect(status()).toBe('No slots posted for this night. Check back later.');
    expect(container.querySelectorAll('.route-status')).toHaveLength(3);
    expect(container.querySelector('.route-status').textContent).toBe('No slots posted');
    section.stop();
  });
  it('says all slots are filled when every slot is full', async () => {
    const claimStore = createMemoryClaimStore();
    const loaded = await sampleSlots()(TONIGHT);
    for (const slot of loaded.slots) {
      for (let seat = 0; seat < slot.needed; seat += 1) {
        const id = `${slot.id}-${seat}`;
        await claimStore.claim(slot, { id, displayName: id, trained: false }, EVENING);
      }
    }
    const { section } = await mount({ claimStore, loadSlots: async () => loaded });
    expect(status()).toBe('All slots are filled. Check back later.');
    expect(container.querySelectorAll('.route-status')[0].textContent).toBe('Fully staffed');
    expect(container.querySelector('.slot-line')).toBeNull();
    section.stop();
  });
  it('says the patrols have ended once every window is over', async () => {
    const loaded = await sampleSlots()(TONIGHT);
    const { section } = await mount({ now: AFTER_DAWN, loadSlots: async () => loaded });
    expect(status()).toBe("Tonight's patrols have ended.");
    expect(container.querySelector('.route-status').textContent).toBe('Patrol ended');
    expect(container.querySelector('.slot-line')).toBeNull();
    section.stop();
  });
  it('says the slots failed to load, keeps the routes and retries', async () => {
    let attempts = 0;
    const flaky = async (nightOf) => {
      attempts += 1;
      if (attempts === 1) {
        return {
          routes: SAMPLE_ROUTES,
          slots: [],
          loaded: [],
          failed: [{ id: 'sample', reason: 'x' }],
          dropped: 0,
        };
      }
      return sampleSlots()(nightOf);
    };
    const { section } = await mount({ loadSlots: flaky });
    expect(status()).toBe('Could not load slots. Showing none. Retry.');
    expect(names()).toHaveLength(3);
    expect(container.querySelector('.route-status')).toBeNull();
    container.querySelector('.routes-retry').click();
    await settle();
    expect(container.querySelector('.routes-retry')).toBeNull();
    expect(container.querySelectorAll('.slot-line')).toHaveLength(4);
    section.stop();
  });
  it('shows the failure line when the loader itself throws', async () => {
    const broken = async () => {
      throw new Error('down');
    };
    const { section } = await mount({ loadSlots: broken });
    expect(status()).toBe('Could not load slots. Showing none. Retry.');
    expect(container.querySelector('.routes-retry')).not.toBeNull();
    expect(names()).toHaveLength(0);
    section.stop();
  });
  it('ranks routes on a replay night with a label and no slots', async () => {
    const record = findReplayNight('news-2023-10-04');
    const context = fakeContext();
    context.store.set({ nightId: record.id });
    const section = mountRoutesSection(container, {
      ...context,
      loadBuildings: async () => ({ buildings: realBuildings(), loaded: [], failed: [] }),
      now: () => EVENING,
      loadSlots: sampleSlots(),
    });
    section.update(
      nightScoring({
        record,
        weatherResult: {
          weather: record.weather,
          source: 'saved',
          label: 'Saved weather',
          notes: [],
        },
        city: CHICAGO,
      }),
    );
    await settle();
    await settle();
    const labels = [...container.querySelectorAll('.badge')].map((badge) => badge.textContent);
    expect(labels).toContain('Replay night');
    expect(status()).toBe('Slots are offered for tonight and the next two nights only.');
    expect(names()).toHaveLength(3);
    expect(container.querySelector('.slot-line')).toBeNull();
    expect(container.querySelector('button.primary')).toBeNull();
    section.stop();
  });
  it('says a route is not rated when none of its places can be scored', async () => {
    const unknown = { id: 'blank', name: 'Blank route', placeIds: ['nowhere-1'], source: 'sample' };
    const loaded = {
      routes: [unknown],
      slots: [],
      loaded: [{ id: 's', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    };
    const { section } = await mount({ loadSlots: async () => loaded });
    expect(container.querySelector('.risk-badge')).toBeNull();
    expect(container.textContent).toContain('Not rated: no building data for this route yet.');
    section.stop();
  });
});
