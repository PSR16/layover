/**
 * Drawing for the routes section: the state it keeps, the header, the one status line and the
 * route list. Everything is set with textContent. Loading and events live in routes-section.ts.
 */
import { createBadge } from '../components/badge.ts';
import { createCredits } from '../components/credits.ts';
import { createRouteRow } from '../components/route-row.ts';
import type { AppContext } from '../context.ts';
import { buildCredits } from '../lib/credits.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import {
  LOADING_SLOTS,
  REPLAY_NIGHT_LABEL,
  RETRY_BUTTON,
  ROUTES_HEADING,
  SAMPLE_LABEL,
  SLOTS_LOAD_FAILED,
  SLOTS_PARTIAL,
} from '../lib/patrol-copy.ts';
import type { PlaceCandidate } from '../lib/place-builder.ts';
import { rankCandidates } from '../lib/place-ranking.ts';
import { buildRouteRows, listNotice, type RouteRow } from '../lib/route-rows.ts';
import type { Claim } from '../lib/patrol-types.ts';
import type { MergedBuildings } from '../lib/source-types.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { PlacesSection } from './places-section.ts';
export interface Night {
  nightOf: string;
  isReplay: boolean;
}
export interface PlacesBox {
  box: HTMLElement;
  section: PlacesSection | null;
  open: boolean;
}
export interface State {
  scoring: NightScoring | null;
  buildings: MergedBuildings | null;
  /** The one building load, shared with each route's places list. */
  buildingsLoad: Promise<MergedBuildings>;
  candidates: PlaceCandidate[] | null;
  night: Night | null;
  slots: LoadedSlots | null;
  /** The slot loader itself threw. */
  slotsFailed: boolean;
  claims: Claim[];
  boxes: Map<string, PlacesBox>;
  request: number;
  stopped: boolean;
}
function textNode(page: Document, tag: string, className: string, content: string): HTMLElement {
  const node = page.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}
function statusNode(page: Document, content: string): HTMLElement {
  const node = textNode(page, 'p', 'board-status', content);
  node.setAttribute('role', 'status');
  return node;
}
function failureText(state: State): string | null {
  const { slots } = state;
  if (state.slotsFailed || (slots && slots.loaded.length === 0 && slots.failed.length > 0)) {
    return SLOTS_LOAD_FAILED;
  }
  return slots && slots.failed.length > 0 ? SLOTS_PARTIAL : null;
}
export function ensureBox(page: Document, state: State, routeId: string): PlacesBox {
  const known = state.boxes.get(routeId);
  if (known) {
    return known;
  }
  const entry: PlacesBox = { box: page.createElement('div'), section: null, open: false };
  entry.box.className = 'route-places';
  state.boxes.set(routeId, entry);
  return entry;
}
export interface Drawing {
  page: Document;
  container: HTMLElement;
  context: AppContext;
  state: State;
  redraw: () => void;
  retry: () => void;
  toggle: (routeId: string, placeIds: string[]) => void;
}
function createHeader(drawing: Drawing, isSample: boolean): HTMLElement {
  const { page, state } = drawing;
  const header = page.createElement('div');
  header.className = 'routes-header';
  header.append(textNode(page, 'h2', 'board-title', ROUTES_HEADING));
  if (isSample) {
    header.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  }
  if (state.night?.isReplay) {
    header.append(createBadge(page, { text: REPLAY_NIGHT_LABEL, tone: 'replay' }));
  }
  return header;
}
function createRetry(drawing: Drawing): HTMLButtonElement {
  const button = drawing.page.createElement('button');
  button.type = 'button';
  button.className = 'routes-retry';
  button.textContent = RETRY_BUTTON;
  button.addEventListener('click', drawing.retry);
  return button;
}
function nameLookup(state: State, candidates: PlaceCandidate[]): Record<string, string> {
  const pairs: [string, string][] = [];
  for (const entry of state.buildings?.buildings ?? []) {
    if (entry.name) pairs.push([entry.id, entry.name]);
  }
  for (const entry of candidates) {
    if (entry.name) pairs.push([String(entry.place.id), entry.name]);
  }
  return Object.fromEntries(pairs);
}
function rowsOf(state: State, context: AppContext): RouteRow[] | null {
  const { scoring, candidates, slots, night } = state;
  if (!scoring || !candidates || !slots || !night) {
    return null;
  }
  const ranked = rankCandidates(candidates, scoring.conditions, scoring.overrides);
  return buildRouteRows({
    routes: slots.routes,
    slots: slots.slots,
    claims: state.claims,
    ranked,
    names: nameLookup(state, candidates),
    now: context.now?.() ?? new Date(),
    timeZone: context.city.timeZone,
  });
}
/** The one status line: loading, a failure, or why nothing can be claimed. */
function statusLine(state: State, context: AppContext, rows: RouteRow[] | null): string | null {
  if (!rows || !state.night || !state.slots) {
    return LOADING_SLOTS;
  }
  const failure = failureText(state);
  if (failure) {
    return failure;
  }
  const now = context.now?.() ?? new Date();
  return listNotice(state.slots.slots, state.claims, now, state.night.isReplay);
}
function createList(drawing: Drawing, rows: RouteRow[]): HTMLElement {
  const { page, state } = drawing;
  const list = page.createElement('ul');
  list.className = 'route-list';
  for (const row of rows) {
    const entry = ensureBox(page, state, row.route.id);
    list.append(
      createRouteRow(page, row, {
        placesBox: entry.box,
        open: entry.open,
        onToggle: () => drawing.toggle(row.route.id, row.route.placeIds),
      }),
    );
  }
  return list;
}
export function draw(drawing: Drawing) {
  const { page, container, context, state } = drawing;
  const rows = rowsOf(state, context);
  const failure = failureText(state);
  const line = statusLine(state, context, rows);
  // No slot status word while slots are unknown: "No slots posted" would be false.
  const shown = (rows ?? []).map((row) => (failure ? { ...row, statusText: null } : row));
  const credits = createCredits(
    page,
    buildCredits({ usesBuildingData: (state.buildings?.buildings.length ?? 0) > 0 }),
  );
  container.replaceChildren(
    createHeader(
      drawing,
      shown.some((row) => row.isSample),
    ),
    ...(line ? [statusNode(page, line)] : []),
    ...(failure ? [createRetry(drawing)] : []),
    createList(drawing, shown),
    ...(credits ? [credits] : []),
  );
}
