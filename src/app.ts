/**
 * Starts the app: the frame, the two views and the hash router (R1, R2). Everything the views
 * need arrives in one context object, so tests can start the app with fake weather loaders and no
 * network. main.ts calls this with the real page.
 */
import type { AppContext, WeatherLoaders } from './context.ts';
import { createSampleSlotSource, loadSlots as loadSlotsFromSources } from './api/slot-sources.ts';
import { loadAllAreas, staticSource } from './api/sources.ts';
import { loadReplayWeather, loadTonightWeather } from './api/weather.ts';
import { DEFAULT_CITY_ID, getCity } from './config/city.ts';
import { sampleClaimsFor } from './data/sample-claims.ts';
import { RADAR_ATTRIBUTION, REPLAY_NIGHTS } from './data/replay-nights.ts';
import type { City } from './lib/types.ts';
import { nightOfTonight } from './lib/tonight.ts';
import { startRouter } from './router.ts';
import { createSelectionStore } from './selection.ts';
import { createLocalClaimStore } from './store/local-claim-store.ts';
import { createPersonStore } from './store/person-store.ts';
import type { Slot } from './lib/patrol-types.ts';
import { createShell } from './views/app-shell.ts';
import { renderOrgView } from './views/org-view.ts';
import { renderVolunteerView } from './views/volunteer-view.ts';

const VIEWS = { volunteer: renderVolunteerView, org: renderOrgView };
const REAL_LOADERS: WeatherLoaders = {
  loadReplayWeather: (record, location) => loadReplayWeather(record, location),
  loadTonightWeather: (location) => loadTonightWeather(location),
};

/**
 * @param {{ root: HTMLElement, browserWindow: Window, deps?: { loaders?: object, city?: object } }} options
 * @returns {() => void} stops the app
 */
export interface AppOptions {
  root: HTMLElement;
  browserWindow: Window;
  deps?: {
    loaders?: WeatherLoaders;
    city?: City;
    loadBuildings?: AppContext['loadBuildings'];
    loadLiveBuildings?: AppContext['loadLiveBuildings'];
    claimStore?: AppContext['claimStore'];
    personStore?: AppContext['personStore'];
    loadSlots?: AppContext['loadSlots'];
    now?: AppContext['now'];
  };
}
function tonightOf(city: City, now: () => Date): string {
  return nightOfTonight(now(), { ...city.center, timeZone: city.timeZone });
}

/**
 * Local defaults for slots, claims and the person (spec 3 R22). The claim store learns slot
 * windows from every load, so an overlap is still refused after a reload once slots are shown.
 */
function localSlotDefaults(deps: NonNullable<AppOptions['deps']>, city: City, now: () => Date) {
  const known = new Map<string, Slot>();
  const sources = deps.now ? [createSampleSlotSource(now, city)] : undefined;
  const baseLoad = deps.loadSlots ?? ((nightOf: string) => loadSlotsFromSources(nightOf, sources));
  const loadSlots: NonNullable<AppContext['loadSlots']> = async (nightOf) => {
    const loaded = await baseLoad(nightOf);
    for (const slot of loaded.slots) known.set(slot.id, slot);
    return loaded;
  };
  const claimStore =
    deps.claimStore ??
    createLocalClaimStore({
      sampleClaims: (nightOf) => (nightOf === tonightOf(city, now) ? sampleClaimsFor(nightOf) : []),
      knownSlots: () => [...known.values()],
    });
  return { loadSlots, claimStore, personStore: deps.personStore ?? createPersonStore() };
}

/** Builds the context: the given dependencies, then local defaults for everything else. */
export function createAppContext(deps: NonNullable<AppOptions['deps']> = {}): AppContext {
  const city = deps.city ?? getCity(DEFAULT_CITY_ID);
  const now = deps.now ?? (() => new Date());
  return {
    city,
    records: REPLAY_NIGHTS,
    store: createSelectionStore(),
    loaders: deps.loaders ?? REAL_LOADERS,
    loadBuildings: deps.loadBuildings ?? (() => loadAllAreas([staticSource])),
    loadLiveBuildings:
      deps.loadLiveBuildings ?? (deps.loadBuildings ? undefined : () => loadAllAreas()),
    datasetAttribution: RADAR_ATTRIBUTION,
    ...localSlotDefaults(deps, city, now),
    now,
  };
}

export function startApp({ root, browserWindow, deps = {} }: AppOptions): () => void {
  const context = createAppContext(deps);
  const shell = createShell(root);
  let cleanup = () => {};
  const stopRouter = startRouter({
    browserWindow,
    onRoute(route) {
      cleanup();
      shell.showRoute(route.name);
      cleanup = VIEWS[route.name](shell.main, context) ?? (() => {});
    },
  });
  return () => {
    cleanup();
    stopRouter();
  };
}
