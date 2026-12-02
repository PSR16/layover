/**
 * Drawing for the coverage gaps section (spec 4 R4, R14): header, one status line, the gap rows.
 * Everything is set with textContent. Loading and events live in gaps-section.ts.
 */
import { createBadge } from '../components/badge.ts';
import { createGapRow } from '../components/gap-row.ts';
import type { AppContext } from '../context.ts';
import { WINDOW_OFFSETS } from '../config/slots.ts';
import { locationOf } from '../lib/city-config.ts';
import { buildGapRows, type GapRowModel } from '../lib/gap-rows.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import {
  ALL_SLOTS_ENDED,
  GAPS_HEADING,
  GAPS_NONE,
  LOADING_SLOTS,
  REPLAY_NIGHT_LABEL,
  RETRY_BUTTON,
  SAMPLE_LABEL,
  SLOTS_DAMAGED,
  SLOTS_LOAD_FAILED,
  SLOTS_LOAD_FAILED_KEPT,
  SLOTS_NOT_PERSISTENT,
  SLOTS_PARTIAL,
  SLOTS_TONIGHT_ONLY,
} from '../lib/patrol-copy.ts';
import type { Claim } from '../lib/patrol-types.ts';
import type { PlaceCandidate } from '../lib/place-builder.ts';
import { rankCandidates } from '../lib/place-ranking.ts';
import { isSampleRoute } from '../lib/route-rows.ts';
import { slotWindow } from '../lib/slot-windows.ts';
import type { OrgUi } from './org-ui.ts';
import type { EditorHost } from './slot-editor-actions.ts';
import { editorFor } from './slot-editor-view.ts';
import { createSurgeState, surgeNodes, type SurgeState } from './surge-draw.ts';

export interface GapsState {
  scoring: NightScoring | null;
  candidates: PlaceCandidate[] | null;
  night: { nightOf: string; isReplay: boolean } | null;
  slots: LoadedSlots | null;
  /** The last slot load threw or every source failed. */
  failed: boolean;
  claims: Claim[];
  /** Saved slots were damaged and discarded. Said once, kept for the session (R6). */
  damaged: boolean;
  /** The extra-patrol line: what was posted from it and why a post failed. */
  surge: SurgeState;
  stopped: boolean;
}
export { createSurgeState };

export interface GapsDrawing {
  page: Document;
  /** The part that is redrawn. */
  container: HTMLElement;
  context: AppContext;
  state: GapsState;
  orgUi: OrgUi;
  host: EditorHost;
  retry: () => void;
  add: (row: GapRowModel) => void;
  redraw: () => void;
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

export function patrolWindow(context: AppContext, nightOf: string) {
  try {
    return slotWindow(nightOf, locationOf(context.city), WINDOW_OFFSETS);
  } catch {
    return null;
  }
}

type GapRows = GapRowModel[] | 'ended' | null;

function rowsFor(drawing: GapsDrawing, nightOf: string): GapRows {
  const { context, state } = drawing;
  const { scoring, candidates, slots } = state;
  if (!scoring || !candidates || !slots) return null;
  const now = context.now?.() ?? new Date();
  const window = patrolWindow(context, nightOf);
  if (!window || now.getTime() >= Date.parse(window.endsAt)) return 'ended';
  return buildGapRows({
    routes: slots.routes,
    slots: slots.slots,
    claims: state.claims,
    ranked: rankCandidates(candidates, scoring.conditions, scoring.overrides),
    window,
    now,
    timeZone: context.city.timeZone,
  });
}

function rowsOf(drawing: GapsDrawing): GapRows {
  const { night } = drawing.state;
  return night && !night.isReplay ? rowsFor(drawing, night.nightOf) : null;
}

/** Why the slots are not (all) shown, or null. Slots already on screen stay when a reload fails. */
function failureText(state: GapsState): string | null {
  const { slots } = state;
  if (!slots) return state.failed ? SLOTS_LOAD_FAILED : null;
  if (state.failed) return SLOTS_LOAD_FAILED_KEPT;
  if (slots.loaded.length === 0 && slots.failed.length > 0) return SLOTS_LOAD_FAILED;
  return slots.failed.length > 0 ? SLOTS_PARTIAL : null;
}

function createHeader(drawing: GapsDrawing, showSample: boolean): HTMLElement {
  const { page, state } = drawing;
  const header = page.createElement('div');
  header.className = 'routes-header';
  const title = line(page, 'h2', 'board-title', GAPS_HEADING);
  title.tabIndex = -1;
  header.append(title);
  if (showSample) header.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  if (state.night?.isReplay)
    header.append(createBadge(page, { text: REPLAY_NIGHT_LABEL, tone: 'replay' }));
  return header;
}

function createRetry(drawing: GapsDrawing): HTMLButtonElement {
  const button = drawing.page.createElement('button');
  button.type = 'button';
  button.className = 'routes-retry';
  button.textContent = RETRY_BUTTON;
  button.addEventListener('click', drawing.retry);
  return button;
}

function createList(drawing: GapsDrawing, rows: GapRowModel[]): HTMLElement {
  const { page, host } = drawing;
  const list = page.createElement('ul');
  list.className = 'gap-list';
  for (const row of rows) {
    list.append(
      createGapRow(page, row, {
        editor: editorFor(page, host, `gap:${row.key}`),
        onAdd: () => drawing.add(row),
      }),
    );
  }
  return list;
}

function storageLines(drawing: GapsDrawing): HTMLElement[] {
  const { page, state, context } = drawing;
  const texts = [
    ...(state.damaged ? [SLOTS_DAMAGED] : []),
    ...(context.slotStore?.isPersistent?.() === false ? [SLOTS_NOT_PERSISTENT] : []),
  ];
  return texts.map((content) => line(page, 'p', 'storage-notice', content));
}

function listOrState(drawing: GapsDrawing, rows: GapRows): HTMLElement[] {
  if (rows === 'ended') return [status(drawing.page, ALL_SLOTS_ENDED)];
  if (rows === null) return [];
  if (rows.length === 0) return [status(drawing.page, GAPS_NONE)];
  return [createList(drawing, rows)];
}

/** The one status line and what follows it: a retry button, a state sentence, or the rows. */
function createBody(drawing: GapsDrawing, rows: GapRows): HTMLElement[] {
  const { page, state } = drawing;
  if (state.night?.isReplay) return [status(page, SLOTS_TONIGHT_ONLY)];
  const failure = failureText(state);
  const failed = failure ? [status(page, failure), createRetry(drawing)] : [];
  if (rows === null && !state.slots) return failure ? failed : [status(page, LOADING_SLOTS)];
  return [...failed, ...listOrState(drawing, rows)];
}

/** The `data-focus-key` of the focused element inside `container`, so a redraw can give it back. */
function focusKeyIn(container: HTMLElement): string | null {
  const active = container.ownerDocument.activeElement;
  return active instanceof HTMLElement && container.contains(active)
    ? (active.dataset.focusKey ?? null)
    : null;
}
function restoreFocus(container: HTMLElement, key: string | null): void {
  const active = container.ownerDocument.activeElement;
  if (!key || (active && active !== container.ownerDocument.body)) return;
  const found = [...container.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (element) => element.dataset.focusKey === key,
  );
  found?.focus();
}
function windowOf(drawing: GapsDrawing) {
  const { night } = drawing.state;
  return night && !night.isReplay ? patrolWindow(drawing.context, night.nightOf) : null;
}
export function draw(drawing: GapsDrawing): void {
  const { container, state } = drawing;
  const rows = rowsOf(drawing);
  const keptFocus = focusKeyIn(container);
  const listed = Array.isArray(rows) && rows.length > 0;
  const sample = listed && (state.slots?.routes ?? []).some(isSampleRoute);
  container.replaceChildren(
    createHeader(drawing, sample),
    ...storageLines(drawing),
    ...surgeNodes(drawing, listed ? rows : [], listed ? windowOf(drawing) : null),
    ...createBody(drawing, rows),
  );
  drawing.orgUi.applyFocus(container);
  restoreFocus(container, keptFocus);
  drawing.orgUi.afterDraw();
}
