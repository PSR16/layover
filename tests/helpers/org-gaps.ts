// Shared setup for the org view gap tests. Not a test file.
import { createAppContext } from '../../src/app.ts';
import {
  createCoordinatorSlotSource,
  createSampleSlotSource,
  loadSlots,
} from '../../src/api/slot-sources.ts';
import { CHICAGO } from '../../src/config/city.ts';
import { createMemoryClaimStore } from '../../src/store/local-claim-store.ts';
import { createMemorySlotStore } from '../../src/store/local-slot-store.ts';
import { createPersonStore } from '../../src/store/person-store.ts';
import { createRosterStore } from '../../src/store/roster-store.ts';
import { renderOrgView } from '../../src/views/org-view.ts';
import { fakeLoaders, settle } from './app-context.ts';
import { realBuildings } from './buildings.ts';
import { EVENING, TONIGHT } from './routes-section.ts';

const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
export const HOSTILE = '<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>';
export const person = { id: 'p1', displayName: 'Sam', trained: false };

export interface Options {
  now?: Date;
  loadSlots?: (nightOf: string) => Promise<unknown>;
  sampleRoutes?: string[];
}

/** An org view with memory stores. `sampleRoutes` limits which routes the sample source offers. */
export async function mountOrg(
  container: HTMLElement,
  { now = EVENING, ...options }: Options = {},
) {
  const clock = { now };
  const claimStore = createMemoryClaimStore();
  const slotStore = createMemorySlotStore({
    location,
    newId: () => `slot-${Math.random()}`,
    // The same count the app gives the store, so edits are checked against real claims (R18).
    countClaims: async (slotId) =>
      (await claimStore.list(TONIGHT)).filter((claim) => claim.slotId === slotId).length,
  });
  const sample = createSampleSlotSource(() => clock.now, CHICAGO);
  const only = options.sampleRoutes;
  const limited = {
    id: 'sample',
    load: async (nightOf: string) => {
      const loaded = await sample.load(nightOf);
      return only
        ? { ...loaded, slots: loaded.slots.filter((slot) => only.includes(slot.routeId)) }
        : loaded;
    },
  };
  const sources = [createCoordinatorSlotSource(slotStore, () => clock.now, CHICAGO), limited];
  const context = createAppContext({
    now: () => clock.now,
    loaders: fakeLoaders(),
    loadBuildings: async () => ({ buildings: realBuildings(), loaded: [], failed: [] }),
    claimStore,
    personStore: createPersonStore({ storage: null, eventTarget: null }),
    rosterStore: createRosterStore({ storage: null, eventTarget: null }),
    slotStore,
    loadSlots: (options.loadSlots ?? ((nightOf: string) => loadSlots(nightOf, sources))) as never,
  });
  const stop = renderOrgView(container, context);
  await settle();
  await settle();
  return { context, claimStore, slotStore, clock, stop };
}

export function queries(container: HTMLElement) {
  const rows = () => [...container.querySelectorAll<HTMLElement>('.gap-row')];
  const sentences = () => rows().map((row) => row.querySelector('.gap-sentence')?.textContent);
  const status = () =>
    container.querySelector('[aria-label="Coverage gaps"] .board-status')?.textContent;
  return { rows, sentences, status };
}
export const slotOn = (routeId: string) => ({
  id: `${routeId}:${TONIGHT}`,
  routeId,
  nightOf: TONIGHT,
  startsAt: '2026-11-27T11:45:00.000Z',
  endsAt: '2026-11-27T13:15:00.000Z',
  needed: 1,
  kind: 'regular',
  source: 'sample',
});
