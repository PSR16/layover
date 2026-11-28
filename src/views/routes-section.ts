/**
 * The routes section of the volunteer view (spec 3 R34, R35, R42 to R45): routes ranked by risk
 * for the chosen night, each with its open slots or a status word, and its places under
 * "Show places". Read-only here; claim buttons come with the claim flow. Slots, claims and
 * buildings load once per night; a redraw only recomputes what is shown.
 */
import type { AppContext } from '../context.ts';
import { HOTSPOTS } from '../data/hotspots.ts';
import { locationOf } from '../lib/city-config.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import { buildPlaceCandidates } from '../lib/place-builder.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import type { MergedBuildings } from '../lib/source-types.ts';
import { mountPlacesSection } from './places-section.ts';
import { draw, ensureBox, type Drawing, type Night, type State } from './routes-draw.ts';
export interface RoutesSection {
  /** Rank the routes for a night. Call again whenever the night panel redraws. */
  update: (scoring: NightScoring) => void;
  stop: () => void;
}
function selectedNight(context: AppContext): Night {
  const record = context.records.find((entry) => entry.id === context.store.get().nightId);
  if (record) {
    return { nightOf: record.night, isReplay: true };
  }
  const now = context.now?.() ?? new Date();
  return { nightOf: nightOfTonight(now, locationOf(context.city)), isReplay: false };
}
function openPlaces(drawing: Drawing, routeId: string, placeIds: string[]) {
  const { page, context, state } = drawing;
  const entry = ensureBox(page, state, routeId);
  entry.open = !entry.open;
  if (entry.open && !entry.section) {
    entry.section = mountPlacesSection(entry.box, {
      city: context.city,
      hotspots: HOTSPOTS,
      loadBuildings: () => state.buildingsLoad,
      compact: true,
      placeIds,
      showCredits: false,
    });
    if (state.scoring) {
      entry.section.update(state.scoring);
    }
  }
  drawing.redraw();
}
async function loadNight(drawing: Drawing) {
  const { context, state } = drawing;
  const { loadSlots, claimStore } = context;
  if (!loadSlots || !state.night) {
    return;
  }
  state.request += 1;
  const mine = state.request;
  const { nightOf } = state.night;
  state.slotsFailed = false;
  state.slots = null;
  drawing.redraw();
  const [slots, claims] = await Promise.all([
    loadSlots(nightOf).catch(() => null),
    claimStore?.list(nightOf).catch(() => []) ?? Promise.resolve([]),
  ]);
  if (mine !== state.request || state.stopped) {
    return;
  }
  state.slotsFailed = slots === null;
  state.slots = slots ?? { routes: [], slots: [], loaded: [], failed: [], dropped: 0 };
  state.claims = claims;
  drawing.redraw();
}
function createState(buildingsLoad: Promise<MergedBuildings>): State {
  return {
    scoring: null,
    buildings: null,
    buildingsLoad,
    candidates: null,
    night: null,
    slots: null,
    slotsFailed: false,
    claims: [],
    boxes: new Map(),
    request: 0,
    stopped: false,
  };
}
function updateNight(drawing: Drawing, scoring: NightScoring) {
  const { state, context } = drawing;
  state.scoring = scoring;
  const night = selectedNight(context);
  const changed = night.nightOf !== state.night?.nightOf || night.isReplay !== state.night.isReplay;
  state.night = night;
  for (const entry of state.boxes.values()) entry.section?.update(scoring);
  if (changed) void loadNight(drawing);
  else drawing.redraw();
}
export function mountRoutesSection(container: HTMLElement, context: AppContext): RoutesSection {
  const buildingsLoad = context
    .loadBuildings()
    .catch((): MergedBuildings => ({ buildings: [], loaded: [], failed: [] }));
  const state = createState(buildingsLoad);
  const drawing: Drawing = {
    page: container.ownerDocument,
    container,
    context,
    state,
    redraw: () => draw(drawing),
    retry: () => void loadNight(drawing),
    toggle: (routeId, placeIds) => openPlaces(drawing, routeId, placeIds),
  };
  void buildingsLoad.then((buildings) => {
    state.buildings = buildings;
    state.candidates = buildPlaceCandidates(buildings.buildings, HOTSPOTS, context.city);
    if (!state.stopped) drawing.redraw();
  });
  draw(drawing);
  return {
    update: (scoring) => updateNight(drawing, scoring),
    stop() {
      state.stopped = true;
      state.request += 1;
      for (const entry of state.boxes.values()) entry.section?.stop();
    },
  };
}
