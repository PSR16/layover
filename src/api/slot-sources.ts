/**
 * The slot source list and the loader (spec 3 R3, R4, R5, R8, R42). The sample source offers
 * dawn slots for tonight and the next two nights and nothing for any other night, so replay
 * nights get no slots. A source that fails is reported and skipped and never blocks another one,
 * as in `loadBuildings`. A coordinator source (spec 4) is one new module and one list entry.
 */
import { CHICAGO } from '../config/city.ts';
import { NIGHTS_OFFERED, SAMPLE_NEEDED_DEFAULT, WINDOW_OFFSETS } from '../config/slots.ts';
import { SAMPLE_ROUTES } from '../data/routes.ts';
import { mergeSlotLists } from '../lib/slot-merge.ts';
import { keepValidRoutes, keepValidSlots } from '../lib/patrol-validate.ts';
import { snapWindow } from '../lib/surge-plan.ts';
import { slotWindow } from '../lib/slot-windows.ts';
import { localDate, nightOfTonight } from '../lib/tonight.ts';
import type { Route, Slot, SlotSource, SlotStore } from '../lib/patrol-types.ts';
import type { City } from '../lib/types.ts';

const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DATE_LENGTH = 10;
/** People wanted on tonight's slots that show a partly filled and a full slot (R8, assumption). */
const TONIGHT_NEEDED: Record<string, number> = { 'lakefront-south': 3, 'museum-campus': 1 };
/** The sample extra patrol sits on an elevated route, so the high-night suggestion for Evanston stays open. */
const SURGE_ROUTE_ID = 'lakefront-south';
const SURGE_NEEDED = 2;

function addDays(isoDate: string, days: number): string {
  return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * MILLISECONDS_PER_DAY)
    .toISOString()
    .slice(0, ISO_DATE_LENGTH);
}

function offeredNights(tonight: string): string[] {
  return Array.from({ length: NIGHTS_OFFERED }, (_unused, offset) => addDays(tonight, offset));
}

function slotFor(
  route: Route,
  nightOf: string,
  window: Pick<Slot, 'startsAt' | 'endsAt'>,
  needed: number,
): Slot {
  return {
    id: `${route.id}:${nightOf}`,
    routeId: route.id,
    nightOf,
    ...window,
    needed,
    kind: 'regular',
    source: 'sample',
  };
}

function slotsForNight(
  nightOf: string,
  tonight: string,
  window: Pick<Slot, 'startsAt' | 'endsAt'>,
): Slot[] {
  const isTonight = nightOf === tonight;
  const slots = SAMPLE_ROUTES.map((route) =>
    slotFor(
      route,
      nightOf,
      window,
      (isTonight && TONIGHT_NEEDED[route.id]) || SAMPLE_NEEDED_DEFAULT,
    ),
  );
  if (!isTonight) {
    return slots;
  }
  const surgeRoute = SAMPLE_ROUTES.find((route) => route.id === SURGE_ROUTE_ID) as Route;
  const surge: Slot = {
    ...slotFor(surgeRoute, nightOf, window, SURGE_NEEDED),
    id: `${surgeRoute.id}:${nightOf}:surge`,
    kind: 'surge',
  };
  return [...slots, surge];
}

/** The sample source. The clock and city are arguments so tests control them. */
export function createSampleSlotSource(
  clock: () => Date = () => new Date(),
  city: City = CHICAGO,
): SlotSource {
  const location = { ...city.center, timeZone: city.timeZone };
  return {
    id: 'sample',
    async load(nightOf: string) {
      const now = clock();
      const savedOn = localDate(now, city.timeZone);
      const tonight = nightOfTonight(now, location);
      if (!offeredNights(tonight).includes(nightOf)) {
        return { slots: [], savedOn };
      }
      try {
        return {
          slots: slotsForNight(
            nightOf,
            tonight,
            snapWindow(slotWindow(nightOf, location, WINDOW_OFFSETS)),
          ),
          savedOn,
        };
      } catch (error) {
        if (error instanceof RangeError) {
          return { slots: [], savedOn };
        }
        throw error;
      }
    },
  };
}

export const sampleSlotSource: SlotSource = createSampleSlotSource();

/**
 * Slots a coordinator posted in the app (spec 4 R7). Cancelled slots are kept so they show as
 * cancelled and block claims. List it before the sample source so it wins a duplicate ID.
 */
export function createCoordinatorSlotSource(
  store: SlotStore,
  clock: () => Date = () => new Date(),
  city: City = CHICAGO,
): SlotSource {
  return {
    id: 'coordinator',
    async load(nightOf: string) {
      return { slots: await store.list(nightOf), savedOn: localDate(clock(), city.timeZone) };
    },
  };
}

/** Earlier sources win a duplicate ID (R4). */
export const SLOT_SOURCES: SlotSource[] = [sampleSlotSource];

export interface LoadedSlots {
  routes: Route[];
  slots: Slot[];
  loaded: { id: string; savedOn: string }[];
  failed: { id: string; reason: string }[];
  /** Slots and routes dropped by validation (R2). */
  dropped: number;
}

function reasonOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : 'Could not load';
}

/** Load every source at once, validate, merge, and say which sources failed. */
export async function loadSlots(
  nightOf: string,
  sources: SlotSource[] = SLOT_SOURCES,
  routeList: unknown[] = SAMPLE_ROUTES,
): Promise<LoadedSlots> {
  const { routes, dropped: droppedRoutes } = keepValidRoutes(routeList);
  const knownRouteIds = new Set(routes.map((route) => route.id));
  const settled = await Promise.allSettled(sources.map(async (source) => source.load(nightOf)));
  const result: LoadedSlots = { routes, slots: [], loaded: [], failed: [], dropped: droppedRoutes };
  const lists: Slot[][] = [];
  for (const [index, outcome] of settled.entries()) {
    const { id } = sources[index];
    if (outcome.status === 'rejected') {
      result.failed.push({ id, reason: reasonOf(outcome.reason) });
      continue;
    }
    const kept = keepValidSlots(outcome.value.slots, knownRouteIds);
    lists.push(kept.slots);
    result.dropped += kept.dropped;
    result.loaded.push({ id, savedOn: outcome.value.savedOn });
  }
  result.slots = mergeSlotLists(lists);
  return result;
}
