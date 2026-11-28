// Shared setup for the routes section DOM tests. Not a test file.
import { createSampleSlotSource, loadSlots } from '../../src/api/slot-sources.ts';
import { CHICAGO } from '../../src/config/city.ts';
import { nightScoring } from '../../src/lib/night-conditions.ts';
import { createMemoryClaimStore } from '../../src/store/local-claim-store.ts';
import { createPersonStore } from '../../src/store/person-store.ts';
import { mountRoutesSection } from '../../src/views/routes-section.ts';
import { fakeContext, ROUGH, settle } from './app-context.ts';
import { realBuildings } from './buildings.ts';
/** 9 pm in Chicago on 26 November 2026: tonight is 2026-11-26, the dawn window is still ahead. */
export const EVENING = new Date('2026-11-27T03:00:00Z');
export const AFTER_DAWN = new Date('2026-11-27T14:00:00Z');
export const TONIGHT = '2026-11-26';
export const tonightScoring = () =>
  nightScoring({
    record: null,
    weatherResult: {
      night: TONIGHT,
      weather: { early: ROUGH, middle: ROUGH, late: ROUGH },
      source: 'live',
      label: 'x',
      notes: [],
    },
    city: CHICAGO,
  });
export const sampleSlots =
  (clock = () => EVENING) =>
  (nightOf) =>
    loadSlots(nightOf, [createSampleSlotSource(clock, CHICAGO)]);
export async function mountRoutes(
  container,
  { buildings = realBuildings(), now = EVENING, ...overrides } = {},
) {
  const clock = typeof now === 'function' ? now : () => now;
  const context = {
    ...fakeContext(),
    loadBuildings: async () => ({ buildings, loaded: [], failed: [] }),
    now: clock,
    loadSlots: sampleSlots(clock),
    claimStore: createMemoryClaimStore(),
    personStore: createPersonStore({ storage: null, eventTarget: null }),
    ...overrides,
  };
  const section = mountRoutesSection(container, context);
  section.update(overrides.scoring ?? tonightScoring());
  await settle();
  await settle();
  return { section, context };
}
