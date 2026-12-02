/**
 * The coverage gaps section of the organization view (spec 4 R10 to R15): where a route still
 * needs a person tonight, ranked by risk, with "Add slot" where no slot is posted. Slots and
 * claims reload whenever either store changes, here or in another tab, so a claim in the
 * volunteer view shrinks the list without a reload. Replay nights show no gaps (R2).
 */
import { COORDINATOR_LIMITS } from '../config/coordinator.ts';
import type { AppContext } from '../context.ts';
import { HOTSPOTS } from '../data/hotspots.ts';
import { locationOf } from '../lib/city-config.ts';
import { gapClockTimes } from '../lib/gap-display.ts';
import type { GapRowModel } from '../lib/gap-rows.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import { buildPlaceCandidates, type PlaceCandidate } from '../lib/place-builder.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { Claim } from '../lib/patrol-types.ts';
import { createSurgeState, draw, type GapsDrawing, type GapsState } from './gaps-draw.ts';
import type { OrgUi } from './org-ui.ts';

export interface GapsSection {
  /** Score the routes for a night. Call again whenever the night panel redraws. */
  update: (scoring: NightScoring) => void;
  stop: () => void;
}

function selectedNight(context: AppContext) {
  const record = context.records.find((entry) => entry.id === context.store.get().nightId);
  if (record) return { nightOf: record.night, isReplay: true };
  const now = context.now?.() ?? new Date();
  return { nightOf: nightOfTonight(now, locationOf(context.city)), isReplay: false };
}

function createState(): GapsState {
  return {
    scoring: null,
    candidates: null,
    night: null,
    slots: null,
    failed: false,
    claims: [],
    damaged: false,
    surge: createSurgeState(),
    stopped: false,
  };
}

function fetchNight(context: AppContext, nightOf: string) {
  return Promise.all([
    context.loadSlots?.(nightOf).catch(() => null) ?? Promise.resolve(null),
    context.claimStore?.list(nightOf).catch(() => null) ?? Promise.resolve([]),
  ]);
}

function applyLoaded(drawing: GapsDrawing, slots: LoadedSlots | null, claims: Claim[] | null) {
  const { state, context } = drawing;
  state.failed = slots === null;
  state.slots = slots ?? state.slots;
  state.claims = claims ?? state.claims;
  state.damaged ||= context.slotStore?.consumeDamageNotice?.() === true;
  draw(drawing);
}

/** Reloads slots and claims. A request that is no longer the latest is dropped. */
function createLoader(drawing: GapsDrawing) {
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

/**
 * "Add slot" on a gap opens the form in the row, with the route and the gap's times filled in
 * (R16). The slot itself is posted by the form (slot-editor-actions.ts).
 */
function openAdd(drawing: GapsDrawing, row: GapRowModel) {
  const { context, orgUi } = drawing;
  const { startClock, endClock } = gapClockTimes(row.gap, context.city.timeZone);
  const values = {
    start: startClock,
    end: endClock,
    needed: String(COORDINATOR_LIMITS.defaultNeeded),
  };
  orgUi.open({
    mode: 'add',
    origin: `gap:${row.key}`,
    routeId: row.gap.routeId,
    routeName: row.routeName,
    initial: values,
    values,
    errors: {},
  });
}

function watchStores(drawing: GapsDrawing, reload: () => void): () => void {
  const { context, orgUi, state } = drawing;
  const stops = [
    context.slotStore?.subscribe(reload),
    context.claimStore?.subscribe(reload),
    orgUi.subscribe(() => {
      if (!state.stopped) draw(drawing);
    }),
  ];
  return () => {
    for (const stop of stops) stop?.();
  };
}

function createLiveRegion(page: Document): HTMLElement {
  const live = page.createElement('div');
  live.className = 'live-region';
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  return live;
}

/** Candidates for ranking the routes. A failed building load still lets the gaps show, unrated. */
function loadCandidates(drawing: GapsDrawing): void {
  const { context, state } = drawing;
  const done = (buildings: PlaceCandidate[]) => {
    state.candidates = buildings;
    if (!state.stopped) draw(drawing);
  };
  void context.loadBuildings().then(
    (loaded) => done(buildPlaceCandidates(loaded.buildings, HOTSPOTS, context.city)),
    () => done([]),
  );
}

function updateNight(drawing: GapsDrawing, reload: () => Promise<void>, scoring: NightScoring) {
  const { state, context } = drawing;
  state.scoring = scoring;
  const night = selectedNight(context);
  const changed = night.nightOf !== state.night?.nightOf || night.isReplay !== state.night.isReplay;
  state.night = night;
  if (changed) void reload();
  draw(drawing);
}

export function mountGapsSection(
  container: HTMLElement,
  context: AppContext,
  orgUi: OrgUi,
): GapsSection {
  const page = container.ownerDocument;
  const body = page.createElement('div');
  const live = createLiveRegion(page);
  container.replaceChildren(body, live);
  const state = createState();
  const drawing: GapsDrawing = {
    page,
    container: body,
    context,
    state,
    orgUi,
    host: { context, orgUi, announce: (text) => (live.textContent = text) },
    retry: () => orgUi.retryAll(),
    add: (row) => openAdd(drawing, row),
    redraw: () => draw(drawing),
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
