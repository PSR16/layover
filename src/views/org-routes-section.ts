/**
 * The routes section of the organization view (spec 4 R1, R16 to R21): routes ranked by level,
 * each with all its slots for tonight ("2 of 3 filled", window, state word), "Add slot" on every
 * route, and an inline form to edit, cancel and restore a slot. Slots and claims reload whenever
 * either store changes, here or in another tab, so the board follows the volunteer view. Replay
 * nights show the ranking and no slot controls (R2).
 */
import type { AppContext } from '../context.ts';
import { HOTSPOTS } from '../data/hotspots.ts';
import { locationOf } from '../lib/city-config.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import { buildPlaceCandidates } from '../lib/place-builder.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { Claim } from '../lib/patrol-types.ts';
import { draw, type RoutesDrawing, type RoutesState } from './org-routes-draw.ts';
import type { OrgUi } from './org-ui.ts';

export interface OrgRoutesSection {
  /** Rank the routes for a night. Call again whenever the night panel redraws. */
  update: (scoring: NightScoring) => void;
  stop: () => void;
}

function selectedNight(context: AppContext) {
  const record = context.records.find((entry) => entry.id === context.store.get().nightId);
  if (record) return { nightOf: record.night, isReplay: true };
  const now = context.now?.() ?? new Date();
  return { nightOf: nightOfTonight(now, locationOf(context.city)), isReplay: false };
}

function fetchNight(context: AppContext, nightOf: string) {
  return Promise.all([
    context.loadSlots?.(nightOf).catch(() => null) ?? Promise.resolve(null),
    context.claimStore?.list(nightOf).catch(() => null) ?? Promise.resolve([]),
  ]);
}

function applyLoaded(drawing: RoutesDrawing, slots: LoadedSlots | null, claims: Claim[] | null) {
  const { state } = drawing;
  state.failed = slots === null;
  state.slots = slots ?? state.slots;
  state.claims = claims ?? state.claims;
  draw(drawing);
}

/** Reloads slots and claims. A request that is no longer the latest is dropped. */
function createLoader(drawing: RoutesDrawing) {
  let request = 0;
  return async () => {
    const { context, state } = drawing;
    const nightOf = state.night && !state.night.isReplay ? state.night.nightOf : null;
    if (!nightOf || !context.loadSlots) return;
    request += 1;
    const mine = request;
    const [slots, claims] = await fetchNight(context, nightOf);
    if (mine === request && !state.stopped) applyLoaded(drawing, slots, claims);
  };
}

function createLiveRegion(page: Document): HTMLElement {
  const live = page.createElement('div');
  live.className = 'live-region';
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  return live;
}

function createState(): RoutesState {
  return {
    scoring: null,
    candidates: null,
    night: null,
    slots: null,
    failed: false,
    claims: [],
    stopped: false,
  };
}

function loadCandidates(drawing: RoutesDrawing): void {
  const { context, state } = drawing;
  const done = (found: RoutesState['candidates']) => {
    state.candidates = found;
    if (!state.stopped) draw(drawing);
  };
  void context.loadBuildings().then(
    (loaded) => done(buildPlaceCandidates(loaded.buildings, HOTSPOTS, context.city)),
    () => done([]),
  );
}

function updateNight(drawing: RoutesDrawing, reload: () => Promise<void>, scoring: NightScoring) {
  const { state, context } = drawing;
  state.scoring = scoring;
  const night = selectedNight(context);
  const changed = night.nightOf !== state.night?.nightOf || night.isReplay !== state.night.isReplay;
  state.night = night;
  if (changed) void reload();
  draw(drawing);
}

function watchStores(drawing: RoutesDrawing, reload: () => void): () => void {
  const { context, orgUi } = drawing;
  const stops = [
    context.slotStore?.subscribe(reload),
    context.claimStore?.subscribe(reload),
    orgUi.subscribe(() => {
      if (!drawing.state.stopped) draw(drawing);
    }),
  ];
  return () => {
    for (const stop of stops) stop?.();
  };
}

export function mountOrgRoutesSection(
  container: HTMLElement,
  context: AppContext,
  orgUi: OrgUi,
): OrgRoutesSection {
  const page = container.ownerDocument;
  const body = page.createElement('div');
  const live = createLiveRegion(page);
  container.replaceChildren(body, live);
  const state = createState();
  const drawing: RoutesDrawing = {
    page,
    container: body,
    context,
    state,
    orgUi,
    host: { context, orgUi, announce: (text) => (live.textContent = text) },
    retry: () => orgUi.retryAll(),
  };
  const reload = createLoader(drawing);
  loadCandidates(drawing);
  const stopRetry = orgUi.onRetry(() => void reload());
  const unwatch = watchStores(drawing, () => void reload());
  draw(drawing);
  return {
    update: (scoring) => updateNight(drawing, reload, scoring),
    stop() {
      state.stopped = true;
      unwatch();
      stopRetry();
    },
  };
}
