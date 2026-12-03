/**
 * The routes section of the volunteer view (spec 3 R34, R35, R42 to R45): routes ranked by risk
 * for the chosen night, each with its open slots or a status word, and its places under
 * "Show places". Slot lines carry the claim flow (routes-claim.ts) and boarding passes sit above
 * the routes. Slots, claims and buildings load once per night; a redraw only recomputes what is
 * shown.
 */
import type { AppContext } from '../context.ts';
import { HOTSPOTS } from '../data/hotspots.ts';
import { locationOf } from '../lib/city-config.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import { buildPlaceCandidates } from '../lib/place-builder.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import type { MergedBuildings } from '../lib/source-types.ts';
import { mountPlacesSection } from './places-section.ts';
import { cancelName, refreshClaims, startClaim, submitName } from './routes-claim.ts';
import { draw } from './routes-draw.ts';
import { noteDamage } from './routes-notices.ts';
import { refreshSlots } from './routes-refresh.ts';
import { releaseSlot, undoRelease } from './routes-release.ts';
import {
  ensureBox,
  type Drawing,
  type Night,
  type RoutesHooks,
  type State,
} from './routes-state.ts';
export interface RoutesSection {
  /** Rank the routes for a night. Call again whenever the night panel redraws. */
  update: (scoring: NightScoring) => void;
  /** Draw again with what is already loaded, for example after the selected route changed. */
  redraw: () => void;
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
  state.nameStep = null;
  state.notice = null;
  state.released = null;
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
  noteDamage(state, context);
  drawing.redraw();
}
function createState(buildingsLoad: Promise<MergedBuildings>, live: HTMLElement): State {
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
    nameStep: null,
    notice: null,
    focus: [],
    released: null,
    damaged: false,
    live,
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
/** Claims changed in another tab, or the person did: redraw only when something differs (R20). */
function watchStores(drawing: Drawing): () => void {
  const { claimStore, personStore, slotStore } = drawing.context;
  const { state } = drawing;
  const onClaims = async () => {
    const before = JSON.stringify(state.claims);
    await refreshClaims(drawing);
    if (!state.stopped && JSON.stringify(state.claims) !== before) drawing.redraw();
  };
  const stopClaims = claimStore?.subscribe(() => void onClaims());
  const stopSlots = slotStore?.subscribe(() => {
    if (!state.stopped) void refreshSlots(drawing);
  });
  const stopPerson = personStore?.subscribe(() => {
    if (!state.stopped) drawing.redraw();
  });
  return () => {
    stopClaims?.();
    stopPerson?.();
    stopSlots?.();
  };
}
function createDrawing(parts: Pick<Drawing, 'page' | 'container' | 'context' | 'state' | 'hooks'>) {
  const drawing: Drawing = {
    ...parts,
    redraw: () => draw(drawing),
    retry: () => void loadNight(drawing),
    toggle: (routeId, placeIds) => openPlaces(drawing, routeId, placeIds),
    claim: (slotId) => startClaim(drawing, slotId),
    submitName: (slotId, name, trained) => submitName(drawing, slotId, name, trained),
    cancelName: (slotId) => cancelName(drawing, slotId),
    release: (slotId) => void releaseSlot(drawing, slotId),
    undo: () => void undoRelease(drawing),
  };
  return drawing;
}
export function mountRoutesSection(
  container: HTMLElement,
  context: AppContext,
  hooks: RoutesHooks = {},
): RoutesSection {
  const buildingsLoad = context
    .loadBuildings()
    .catch((): MergedBuildings => ({ buildings: [], loaded: [], failed: [] }));
  const page = container.ownerDocument;
  const body = page.createElement('div');
  const live = page.createElement('div');
  live.className = 'live-region';
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  container.replaceChildren(body, live);
  const state = createState(buildingsLoad, live);
  const drawing = createDrawing({ page, container: body, context, state, hooks });
  void buildingsLoad.then((buildings) => {
    state.buildings = buildings;
    state.candidates = buildPlaceCandidates(buildings.buildings, HOTSPOTS, context.city);
    if (!state.stopped) drawing.redraw();
  });
  draw(drawing);
  const unsubscribe = watchStores(drawing);
  return {
    update: (scoring) => updateNight(drawing, scoring),
    redraw: () => draw(drawing),
    stop() {
      state.stopped = true;
      unsubscribe();
      state.request += 1;
      for (const entry of state.boxes.values()) entry.section?.stop();
    },
  };
}
