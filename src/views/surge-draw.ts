/**
 * The extra-patrol line of the coverage gaps section (spec 4 R22, R23): on tonight, when the night
 * is rated high, one line per high-risk route that has a gap (three at most) with "Post extra
 * patrol". One tap posts a `surge` slot through the `SlotStore`; the line then says "Posted" in
 * place. Nothing is drawn when there is no suggestion. Suggestions are recomputed on every
 * redraw, so they follow slot and claim changes.
 */
import { createSurgeLine, type SurgeLineModel } from '../components/surge-line.ts';
import { COORDINATOR_LIMITS } from '../config/coordinator.ts';
import { effectiveSource } from '../lib/data-source.ts';
import type { GapRowModel } from '../lib/gap-rows.ts';
import { slotRefusalText } from '../lib/patrol-copy.ts';
import type { SlotChangeResult } from '../lib/patrol-types.ts';
import { assessNight } from '../lib/risk.ts';
import { surgeFailedText, surgePostedText } from '../lib/surge-copy.ts';
import { snapWindow, stillPosted, surgeDraft } from '../lib/surge-plan.ts';
import { suggestionText, suggestSurge, type Suggestion } from '../lib/surge-suggestions.ts';
import type { GapsDrawing } from './gaps-draw.ts';

export interface SurgeState {
  nightOf: string | null;
  /** Routes posted from this line on this night, for the "Posted" state. */
  posted: Map<string, { slotId: string; routeName: string }>;
  failures: Map<string, string>;
  /** Routes with a post in flight, so a second tap does nothing. */
  busy: Set<string>;
}
export function createSurgeState(): SurgeState {
  return { nightOf: null, posted: new Map(), failures: new Map(), busy: new Set() };
}

function nameOf(rows: readonly GapRowModel[], routeId: string): string {
  return rows.find((row) => row.gap.routeId === routeId)?.routeName ?? routeId;
}

function suggestionsFor(
  drawing: GapsDrawing,
  rows: readonly GapRowModel[],
  window: { startsAt: string; endsAt: string },
): Suggestion[] {
  const { state } = drawing;
  const { scoring, slots, night } = state;
  if (!scoring || !slots || !night) return [];
  return suggestSurge({
    isTonight: !night.isReplay,
    nightLevel: assessNight(scoring.conditions, scoring.overrides).level,
    nightSample: effectiveSource({ source: scoring.conditions.migration?.source }) === 'sample',
    gaps: rows.map((row) => row.gap),
    routeLevels: new Map(rows.map((row) => [row.gap.routeId, row.level])),
    slots: slots.slots,
    window: snapWindow(window),
    config: COORDINATOR_LIMITS,
  });
}

function refusalOf(result: SlotChangeResult): string {
  return result.status === 'invalid' ? result.reason : slotRefusalText(result.status);
}

async function post(drawing: GapsDrawing, suggestion: Suggestion, routeName: string) {
  const { context, state, orgUi, host } = drawing;
  const { routeId } = suggestion;
  const surge = state.surge;
  if (surge.busy.has(routeId)) return;
  surge.busy.add(routeId);
  surge.failures.delete(routeId);
  const draft = surgeDraft(suggestion, context.city.timeZone);
  const result: SlotChangeResult = (await context.slotStore?.create(
    draft,
    context.now?.() ?? new Date(),
  )) ?? { status: 'storage-failed' };
  surge.busy.delete(routeId);
  if (result.status === 'saved') {
    surge.posted.set(routeId, { slotId: result.slot.id, routeName });
    host.announce(surgePostedText(routeName));
  } else surge.failures.set(routeId, surgeFailedText(refusalOf(result)));
  orgUi.requestFocus(`surge:${routeId}`);
  if (!state.stopped) drawing.redraw();
}

/** Posted lines whose slot is still on. A cancelled one is forgotten, so its suggestion can return. */
function postedModels(drawing: GapsDrawing): SurgeLineModel[] {
  const { posted } = drawing.state.surge;
  const slots = drawing.state.slots?.slots ?? [];
  for (const [routeId, entry] of [...posted]) {
    if (!stillPosted(slots, entry.slotId)) posted.delete(routeId);
  }
  return [...posted].map(([routeId, entry]) => ({
    routeId,
    routeName: entry.routeName,
    text: surgePostedText(entry.routeName),
    sample: false,
    state: 'posted' as const,
  }));
}

function readyModels(
  drawing: GapsDrawing,
  rows: readonly GapRowModel[],
  suggestions: readonly Suggestion[],
): SurgeLineModel[] {
  const { context, state } = drawing;
  return suggestions.map((suggestion) => {
    const routeName = nameOf(rows, suggestion.routeId);
    return {
      routeId: suggestion.routeId,
      routeName,
      text: suggestionText(suggestion, routeName, context.city.timeZone),
      sample: suggestion.sample,
      state: 'ready' as const,
      failure: state.surge.failures.get(suggestion.routeId),
    };
  });
}

/** A new night starts with no posted lines and no failures. */
function resetForNight(state: GapsDrawing['state']): void {
  const nightOf = state.night?.nightOf ?? null;
  if (state.surge.nightOf === nightOf) return;
  state.surge.nightOf = nightOf;
  state.surge.posted.clear();
  state.surge.failures.clear();
}

/** The line or lines to draw above the gap rows. Empty when there is nothing to suggest or show. */
export function surgeNodes(
  drawing: GapsDrawing,
  rows: readonly GapRowModel[],
  window: { startsAt: string; endsAt: string } | null,
): HTMLElement[] {
  const { page, state } = drawing;
  resetForNight(state);
  const postedLines = postedModels(drawing);
  const suggestions = (window ? suggestionsFor(drawing, rows, window) : []).filter(
    (entry) => !state.surge.posted.has(entry.routeId),
  );
  const models = [...postedLines, ...readyModels(drawing, rows, suggestions)];
  if (models.length === 0) return [];
  const list = page.createElement('ul');
  list.className = 'surge-list';
  list.setAttribute('aria-label', 'Extra patrol');
  for (const model of models) {
    const suggestion = suggestions.find((entry) => entry.routeId === model.routeId);
    const onPost = () => suggestion && void post(drawing, suggestion, model.routeName);
    list.append(createSurgeLine(page, model, onPost));
  }
  return [list];
}
