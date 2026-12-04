/**
 * Drawing for the routes section: boarding passes, the header, the one status line and the
 * route list. Everything is set with textContent. Loading and events live in routes-section.ts.
 */
import { createBadge } from '../components/badge.ts';
import { createCredits } from '../components/credits.ts';
import { createRouteRow } from '../components/route-row.ts';
import type { AppContext } from '../context.ts';
import { buildCredits } from '../lib/credits.ts';
import {
  LOADING_SLOTS,
  REPLAY_NIGHT_LABEL,
  RETRY_BUTTON,
  ROUTES_HEADING,
  SAMPLE_LABEL,
  SLOTS_LOAD_FAILED,
  SLOTS_PARTIAL,
} from '../lib/patrol-copy.ts';
import { buildPasses } from '../lib/passes.ts';
import { nightReasonsOf } from '../lib/night-conditions.ts';
import { nameLabel } from '../lib/person.ts';
import type { PlaceCandidate } from '../lib/place-builder.ts';
import { rankCandidates } from '../lib/place-ranking.ts';
import { buildRouteRows, listNotice, type RouteRow, type SlotLine } from '../lib/route-rows.ts';
import type { Person, Route } from '../lib/patrol-types.ts';
import type { Coordinate } from '../lib/types.ts';
import { applyFocus, currentTarget } from './routes-focus.ts';
import { createNotices } from './routes-notices.ts';
import { createPassesSection } from './passes-section.ts';
import { createSlotRenderer, firstClaimableId, firstDetailsId } from './routes-slots.ts';
import { ensureBox, type Drawing, type State } from './routes-state.ts';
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
function createHeader(drawing: Drawing, isSample: boolean, count: number): HTMLElement {
  const { page, state } = drawing;
  const header = page.createElement('div');
  header.className = 'routes-header';
  header.append(textNode(page, 'h2', 'board-title', ROUTES_HEADING));
  if (count > 0) header.append(textNode(page, 'span', 'routes-count', String(count)));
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
function nameLookup(state: State, candidates: readonly PlaceCandidate[]): Record<string, string> {
  const pairs: [string, string][] = [];
  for (const entry of state.buildings?.buildings ?? []) {
    if (entry.name) pairs.push([entry.id, entry.name]);
  }
  for (const entry of candidates) {
    if (entry.name) pairs.push([String(entry.place.id), entry.name]);
  }
  return Object.fromEntries(pairs);
}
function rowsOf(
  state: State,
  context: AppContext,
  names: Record<string, string>,
  person: Person | null,
): RouteRow[] | null {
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
    names,
    personId: person?.id,
    nightReasons: nightReasonsOf(scoring),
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
/** The route name was pressed: select it and keep focus on its name through the redraw. */
function selectRow(drawing: Drawing, routeId: string, select: (routeId: string) => void) {
  drawing.state.focus = [{ kind: 'route', id: routeId }];
  select(routeId);
  // Pressing the selected name again changes nothing, so nothing redraws and the focus stays.
  drawing.state.focus = [];
}

function createRowItem(
  drawing: Drawing,
  row: RouteRow,
  renderSlot: (line: SlotLine) => HTMLElement,
): HTMLElement {
  const { page, state, hooks } = drawing;
  const entry = ensureBox(page, state, row.route.id);
  const select = hooks.onSelectRoute;
  const item = createRouteRow(page, row, {
    placesBox: entry.box,
    open: entry.open,
    onToggle: () => drawing.toggle(row.route.id, row.route.placeIds),
    renderSlot,
    notice: state.notice?.routeId === row.route.id ? state.notice.text : null,
    onSelect: select ? () => selectRow(drawing, row.route.id, select) : undefined,
  });
  item.classList.toggle('route-row-selected', row.route.id === hooks.selectedRouteId?.());
  return item;
}

function createList(drawing: Drawing, rows: RouteRow[]): HTMLElement {
  const { page, context } = drawing;
  const canClaim = Boolean(context.claimStore && context.personStore);
  const renderSlot = createSlotRenderer(
    drawing,
    canClaim ? firstClaimableId(rows, drawing.hooks.selectedRouteId?.()) : null,
    canClaim,
    firstDetailsId(rows),
  );
  const list = page.createElement('ul');
  list.className = 'route-list';
  list.append(...rows.map((row) => createRowItem(drawing, row, renderSlot)));
  return list;
}
function buildPassList(drawing: Drawing, rows: RouteRow[] | null, person: Person | null) {
  const { state, context } = drawing;
  if (!rows || !person || !state.slots || !state.candidates) return null;
  return buildPasses({
    routes: state.slots.routes,
    slots: state.slots.slots,
    claims: state.claims,
    personId: person.id,
    rows,
    names: nameLookup(state, state.candidates),
    timeZone: context.city.timeZone,
  });
}
function createPasses(
  drawing: Drawing,
  passes: ReturnType<typeof buildPassList>,
  person: Person | null,
) {
  const { state } = drawing;
  if (!passes || !person) return null;
  return createPassesSection(drawing.page, {
    passes,
    personLabel: nameLabel(person),
    released: state.released,
    onRelease: drawing.release,
    onUndo: drawing.undo,
  });
}
function createFooter(drawing: Drawing): HTMLElement[] {
  const { page, state, hooks } = drawing;
  const credits = createCredits(
    page,
    buildCredits({
      usesBuildingData: (state.buildings?.buildings.length ?? 0) > 0,
      usesMapData: Boolean(hooks.onRows),
    }),
  );
  return credits ? [credits] : [];
}
function createTop(drawing: Drawing, rows: RouteRow[], line: string | null, failure: boolean) {
  const { page } = drawing;
  return [
    createHeader(
      drawing,
      rows.some((row) => row.isSample),
      rows.length,
    ),
    ...(line ? [statusNode(page, line)] : []),
    ...(failure ? [createRetry(drawing)] : []),
  ];
}
function centreFinder(state: State): (route: Route) => Coordinate | null {
  return (route) => {
    for (const placeId of route.placeIds) {
      const found = state.candidates?.find((entry) => String(entry.place.id) === placeId);
      if (found) return found.coordinate;
    }
    return null;
  };
}
/** Tell the map what was drawn. A map error must never stop the list (spec 7 R37). */
function announceRows(
  drawing: Drawing,
  shown: RouteRow[],
  failure: boolean,
  passCount: number | null,
) {
  const { hooks, state } = drawing;
  try {
    hooks.onRows?.({
      rows: shown,
      centreOf: centreFinder(state),
      levelOnly: failure || Boolean(state.night?.isReplay),
      passCount,
    });
  } catch {
    // The list is drawn regardless.
  }
}
/** Null while the slots are unknown, so a first load is not mistaken for a new pass. */
function passCountOf(rows: RouteRow[] | null, passes: readonly unknown[] | null): number | null {
  return rows ? (passes?.length ?? 0) : null;
}
export function draw(drawing: Drawing) {
  const { container, context, state } = drawing;
  const keep = state.focus.length === 0 ? currentTarget(container) : null;
  if (keep) state.focus = [keep];
  const person = context.personStore?.get() ?? null;
  const names = nameLookup(state, state.candidates ?? []);
  const rows = rowsOf(state, context, names, person);
  const failure = failureText(state) !== null;
  // No slot status word while slots are unknown: "No slots posted" would be false.
  const shown = (rows ?? []).map((row) => (failure ? { ...row, statusText: null } : row));
  const passList = buildPassList(drawing, rows, person);
  const passes = createPasses(drawing, passList, person);
  announceRows(drawing, shown, failure, passCountOf(rows, passList));
  container.replaceChildren(
    ...createNotices(drawing.page, state, context),
    ...(passes ? [passes] : []),
    ...createTop(drawing, shown, statusLine(state, context, rows), failure),
    createList(drawing, shown),
    ...createFooter(drawing),
  );
  state.focus = applyFocus(container, state.focus);
}
