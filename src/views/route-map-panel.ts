/**
 * The route map on the volunteer view (spec 7 R8 to R16, R25, R25a, R37). It starts loading
 * Leaflet when it is created, shows one text-labelled pin per route and draws the selected route's
 * path. Every map error stops here: the list and the claim flow never wait for the map.
 */
import { TILE_DARK_FILTER } from '../config/map.ts';
import { pathBounds, pinBounds, type PinSpec } from '../lib/route-pins.ts';
import { loadLeaflet } from '../map/load-leaflet.ts';
import type { LatLng, LeafletModule } from '../map/leaflet-types.ts';
import { createMapView, type MapView } from '../map/map-view.ts';
export interface RouteMapOptions {
  center: LatLng;
  onSelect: (routeId: string) => void;
  /** Defaults to the real, dynamically imported Leaflet. Tests pass a fake. */
  loadLeafletModule?: () => Promise<LeafletModule>;
}
export interface RouteMapPanel {
  element: HTMLElement;
  /** Draw these pins. `pathOf` gives a route's line, used for the selected route. */
  setPins: (pins: PinSpec[], pathOf: (routeId: string) => [number, number][] | undefined) => void;
  select: (routeId: string | null) => void;
  stop: () => void;
}
export const MAP_LOAD_FAILED = 'Could not load the map. The list still works.';
export const TILES_FAILED = 'Map tiles did not load. Pins and routes still work.';
const RETRY_TEXT = 'Retry';
interface Parts {
  canvas: HTMLElement;
  tileLine: HTMLElement;
  failure: HTMLElement;
  retry: HTMLButtonElement;
}
interface PanelState {
  view: MapView | null;
  pins: PinSpec[];
  pathOf: (routeId: string) => [number, number][] | undefined;
  selectedId: string | null;
  fittedKey: string;
  stopped: boolean;
}
function prefersReducedMotion(page: Document): boolean {
  return Boolean(page.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
function createParts(page: Document): Parts {
  const canvas = page.createElement('div');
  canvas.className = 'map-canvas route-map-canvas';
  canvas.style.setProperty('--tile-filter', TILE_DARK_FILTER);
  const tileLine = page.createElement('p');
  tileLine.className = 'map-tile-line';
  tileLine.setAttribute('aria-live', 'polite');
  tileLine.hidden = true;
  const failure = page.createElement('p');
  failure.className = 'board-status map-failure';
  failure.setAttribute('role', 'status');
  failure.hidden = true;
  const retry = page.createElement('button');
  retry.type = 'button';
  retry.className = 'map-retry';
  retry.textContent = RETRY_TEXT;
  const message = page.createElement('span');
  message.textContent = `${MAP_LOAD_FAILED} `;
  failure.append(message, retry);
  return { canvas, tileLine, failure, retry };
}
function showFailure(parts: Parts, failed: boolean) {
  parts.canvas.hidden = failed;
  parts.failure.hidden = !failed;
}
function pathOfSelected(state: PanelState): [number, number][] | null {
  return state.selectedId === null ? null : (state.pathOf(state.selectedId) ?? null);
}
function selectedPin(state: PanelState): PinSpec | undefined {
  return state.pins.find((pin) => pin.routeId === state.selectedId);
}
/** Path and view for the selected route: its line, fitted; else its pin; else all pins. */
function showSelection(state: PanelState, fit: boolean) {
  const view = state.view;
  if (!view) return;
  view.select(state.selectedId, { pan: false });
  const path = pathOfSelected(state);
  view.setPath(path);
  if (!fit || state.selectedId === null) return;
  const pin = selectedPin(state);
  const bounds = (path && pathBounds(path)) ?? pinBounds(pin ? [pin] : []);
  if (bounds) view.fit(bounds);
}
function drawPins(state: PanelState) {
  const view = state.view;
  if (!view) return;
  const key = state.pins.map((pin) => pin.id).join('|');
  const firstDraw = key !== state.fittedKey;
  view.setMarkers(state.pins, { fit: firstDraw });
  state.fittedKey = key;
  view.select(state.selectedId, { pan: false });
  view.setPath(pathOfSelected(state));
}
async function loadView(page: Document, parts: Parts, state: PanelState, options: RouteMapOptions) {
  showFailure(parts, false);
  try {
    const leaflet = await (options.loadLeafletModule ?? loadLeaflet)();
    if (state.stopped) return;
    state.view = createMapView({
      leaflet,
      container: parts.canvas,
      center: options.center,
      reducedMotion: prefersReducedMotion(page),
      onSelect: options.onSelect,
      onTileErrors: () => {
        parts.tileLine.textContent = TILES_FAILED;
        parts.tileLine.hidden = false;
      },
    });
    drawPins(state);
  } catch {
    fail(parts, state);
  }
}
/** Drop the broken map, say so, and offer a retry. Never throws (spec 7 R37). */
function fail(parts: Parts, state: PanelState) {
  try {
    state.view?.destroy();
  } catch {
    // Already broken.
  }
  state.view = null;
  showFailure(parts, true);
}
function guard(parts: Parts, state: PanelState, action: () => void) {
  try {
    action();
  } catch {
    fail(parts, state);
  }
}
export function createRouteMapPanel(page: Document, options: RouteMapOptions): RouteMapPanel {
  const element = page.createElement('div');
  element.className = 'route-map';
  const parts = createParts(page);
  element.append(parts.canvas, parts.tileLine, parts.failure);
  const state: PanelState = {
    view: null,
    pins: [],
    pathOf: () => undefined,
    selectedId: null,
    fittedKey: '',
    stopped: false,
  };
  const start = () => loadView(page, parts, state, options);
  parts.retry.addEventListener('click', start);
  start();
  const guarded = (action: () => void) => guard(parts, state, action);
  return {
    element,
    setPins(pins, pathOf) {
      state.pins = pins;
      state.pathOf = pathOf;
      guarded(() => drawPins(state));
    },
    select(routeId) {
      // The default selection keeps the view fitted to all pins; a later change fits the route (R13).
      const fit = state.selectedId !== null && routeId !== null && routeId !== state.selectedId;
      state.selectedId = routeId;
      guarded(() => showSelection(state, fit));
    },
    stop() {
      state.stopped = true;
      state.view?.destroy();
      state.view = null;
    },
  };
}
