/**
 * Drawing for the organization routes section (spec 4 R1, R2, R4, R16 to R20): header, one status
 * line, and the ranked routes with their slot lines and forms. Everything is set with
 * textContent. Loading and events live in org-routes-section.ts.
 */
import { createBadge } from '../components/badge.ts';
import { createOrgRouteRow } from '../components/org-route-row.ts';
import { createOrgSlotLine } from '../components/org-slot-line.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { AppContext } from '../context.ts';
import { COORDINATOR_LIMITS } from '../config/coordinator.ts';
import { WINDOW_OFFSETS } from '../config/slots.ts';
import { locationOf } from '../lib/city-config.ts';
import { nightReasonsOf, type NightScoring } from '../lib/night-conditions.ts';
import { buildOrgRoutes, type OrgRouteRow } from '../lib/org-routes-model.ts';
import {
  LOADING_SLOTS,
  REPLAY_NIGHT_LABEL,
  RETRY_BUTTON,
  ROUTES_HEADING,
  SAMPLE_LABEL,
  SLOTS_LOAD_FAILED,
  SLOTS_LOAD_FAILED_KEPT,
  SLOTS_PARTIAL,
  SLOTS_TONIGHT_ONLY,
} from '../lib/patrol-copy.ts';
import type { Claim } from '../lib/patrol-types.ts';
import type { PlaceCandidate } from '../lib/place-builder.ts';
import { rankCandidates } from '../lib/place-ranking.ts';
import { withoutRepeatedReasons } from '../lib/reason-split.ts';
import { isSampleRoute } from '../lib/route-rows.ts';
import { NO_SLOTS_TONIGHT, RETRY_ROUTES_NAME } from '../lib/slot-editor-copy.ts';
import { instantToClock } from '../lib/slot-clock.ts';
import { slotWindow } from '../lib/slot-windows.ts';
import { snapWindow } from '../lib/surge-plan.ts';
import { restoreLine, type EditorHost } from './slot-editor-actions.ts';
import { editorFor } from './slot-editor-view.ts';
import { focusKeyIn, restoreFocus, type OrgUi } from './org-ui.ts';

export interface RoutesState {
  scoring: NightScoring | null;
  candidates: PlaceCandidate[] | null;
  night: { nightOf: string; isReplay: boolean } | null;
  slots: LoadedSlots | null;
  failed: boolean;
  claims: Claim[];
  stopped: boolean;
}

export interface RoutesDrawing {
  page: Document;
  container: HTMLElement;
  context: AppContext;
  state: RoutesState;
  orgUi: OrgUi;
  host: EditorHost;
  retry: () => void;
}

function line(page: Document, tag: string, className: string, content: string): HTMLElement {
  const node = page.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

function status(page: Document, content: string): HTMLElement {
  const node = line(page, 'p', 'board-status', content);
  node.setAttribute('role', 'status');
  return node;
}

function nowOf(context: AppContext): Date {
  return context.now?.() ?? new Date();
}

/** The patrol window of the night, or null when the sun does not rise. */
function windowOf(context: AppContext, nightOf: string) {
  try {
    return snapWindow(slotWindow(nightOf, locationOf(context.city), WINDOW_OFFSETS));
  } catch {
    return null;
  }
}

function rowsOf(drawing: RoutesDrawing): OrgRouteRow[] | null {
  const { state, context } = drawing;
  const { scoring, candidates, slots } = state;
  if (!scoring || !candidates || !slots) return null;
  return buildOrgRoutes({
    routes: slots.routes,
    // A replay night offers no slots; what was loaded for tonight must not show under it (R2).
    slots: state.night?.isReplay ? [] : slots.slots,
    claims: state.claims,
    ranked: rankCandidates(candidates, scoring.conditions, scoring.overrides),
    nightReasons: nightReasonsOf(scoring),
    now: nowOf(context),
    timeZone: context.city.timeZone,
  });
}

function failureText(state: RoutesState): string | null {
  const { slots } = state;
  if (!slots) return state.failed ? SLOTS_LOAD_FAILED : null;
  if (state.failed) return SLOTS_LOAD_FAILED_KEPT;
  if (slots.loaded.length === 0 && slots.failed.length > 0) return SLOTS_LOAD_FAILED;
  return slots.failed.length > 0 ? SLOTS_PARTIAL : null;
}

function createHeader(drawing: RoutesDrawing, rows: OrgRouteRow[] | null): HTMLElement {
  const { page, state } = drawing;
  const header = page.createElement('div');
  header.className = 'routes-header';
  header.append(line(page, 'h2', 'board-title', ROUTES_HEADING));
  if (rows?.some((entry) => isSampleRoute(entry.row.route))) {
    header.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  }
  if (state.night?.isReplay) {
    header.append(createBadge(page, { text: REPLAY_NIGHT_LABEL, tone: 'replay' }));
  }
  return header;
}

function statusText(drawing: RoutesDrawing, rows: OrgRouteRow[] | null): string | null {
  const { state } = drawing;
  if (state.night?.isReplay) return SLOTS_TONIGHT_ONLY;
  const failure = failureText(state);
  if (failure) return failure;
  if (!rows) return LOADING_SLOTS;
  return rows.some((entry) => entry.slots.some((slot) => !slot.cancelled))
    ? null
    : NO_SLOTS_TONIGHT;
}

function slotNodes(drawing: RoutesDrawing, entry: OrgRouteRow): HTMLElement[] {
  const { page, host, orgUi, state } = drawing;
  const editable = state.night?.isReplay === false;
  return entry.slots.map((slot) =>
    createOrgSlotLine(page, slot, {
      editor: editorFor(page, host, `slot:${slot.id}`),
      notice: orgUi.lineNotice(slot.id),
      onEdit: () => openEdit(drawing, entry, slot.id, editable),
      onRestore: () => void restoreLine(host, slot),
    }),
  );
}

function openEdit(drawing: RoutesDrawing, entry: OrgRouteRow, slotId: string, editable: boolean) {
  const found = entry.slots.find((slot) => slot.id === slotId);
  if (!found || !editable) return;
  const values = { start: found.startClock, end: found.endClock, needed: String(found.needed) };
  drawing.orgUi.open({
    mode: 'edit',
    origin: `slot:${slotId}`,
    routeId: entry.row.route.id,
    routeName: entry.row.route.name,
    line: found,
    initial: values,
    values,
    errors: {},
  });
}

function openAdd(drawing: RoutesDrawing, entry: OrgRouteRow) {
  const { night } = drawing.state;
  const window = night ? windowOf(drawing.context, night.nightOf) : null;
  if (!window) return;
  const zone = drawing.context.city.timeZone;
  const values = {
    start: instantToClock(window.startsAt, zone),
    end: instantToClock(window.endsAt, zone),
    needed: String(COORDINATOR_LIMITS.defaultNeeded),
  };
  drawing.orgUi.open({
    mode: 'add',
    origin: `route:${entry.row.route.id}`,
    routeId: entry.row.route.id,
    routeName: entry.row.route.name,
    initial: values,
    values,
    errors: {},
  });
}

function canAddNow(drawing: RoutesDrawing): boolean {
  const { night } = drawing.state;
  if (!night || night.isReplay) return false;
  const window = windowOf(drawing.context, night.nightOf);
  return window !== null && nowOf(drawing.context).getTime() < Date.parse(window.endsAt);
}

function createList(drawing: RoutesDrawing, rows: OrgRouteRow[]): HTMLElement {
  const { page, host } = drawing;
  const canAdd = canAddNow(drawing);
  const list = page.createElement('ul');
  list.className = 'route-list org-routes';
  const reasons = withoutRepeatedReasons(rows.map((entry) => entry.row.reasons));
  for (const [index, entry] of rows.entries()) {
    const shown = { ...entry, row: { ...entry.row, reasons: reasons[index] } };
    list.append(
      createOrgRouteRow(page, shown, {
        slotNodes: slotNodes(drawing, entry),
        editor: editorFor(page, host, `route:${entry.row.route.id}`),
        canAdd,
        onAdd: () => openAdd(drawing, entry),
      }),
    );
  }
  return list;
}

function createRetry(drawing: RoutesDrawing): HTMLButtonElement {
  const button = drawing.page.createElement('button');
  button.type = 'button';
  button.className = 'routes-retry';
  button.textContent = RETRY_BUTTON;
  button.setAttribute('aria-label', RETRY_ROUTES_NAME);
  button.addEventListener('click', drawing.retry);
  return button;
}

export function draw(drawing: RoutesDrawing): void {
  const { page, container, orgUi } = drawing;
  const rows = rowsOf(drawing);
  const message = statusText(drawing, rows);
  const keptFocus = focusKeyIn(container);
  container.replaceChildren(
    createHeader(drawing, rows),
    ...(message ? [status(page, message)] : []),
    ...(failureText(drawing.state) ? [createRetry(drawing)] : []),
    ...(rows ? [createList(drawing, rows)] : []),
  );
  orgUi.applyFocus(container);
  restoreFocus(container, keptFocus);
  orgUi.afterDraw();
}
