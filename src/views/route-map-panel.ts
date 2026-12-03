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
  /** Told when the map is loading, drawn or failed, so the view can pick its layout (R25). */
  onStatus?: (status: MapStatus) => void;
}
export type MapStatus = 'loading' | 'ready' | 'failed';
export interface RouteMapPanel {
  element: HTMLElement;
  /** Draw these pins. `pathOf` gives a route's line, used for the selected route. */
  setPins: (pins: PinSpec[], pathOf: (routeId: string) => [number, number][] | undefined) => void;
  select: (routeId: string | null) => void;
  stop: () => void;
}
export const MAP_LOAD_FAILED =
  'Could not load the map. Routes are listed below. Reload the page to try again.';
export const TILES_FAILED = 'Map tiles did not load. Pins and routes still work.';
interface Parts {
  canvas: HTMLElement;
  tileLine: HTMLElement;
  failure: HTMLElement;
}
interface PanelState {
  view: MapView | null;
  pins: PinSpec[];
  pathOf: (routeId: string) => [number, number][] | undefined;
  selectedId: string | null;
  fittedKey: string;
  stopped: boolean;
  stopResize: (() => void) | null;
  /** What the last fit framed: every pin, or the selected route. A resize frames it again. */
  framed: 'pins' | 'route';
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
  failure.textContent = MAP_LOAD_FAILED;
  return { canvas, tileLine, failure };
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
function reframe(state: PanelState) {
  if (state.framed === 'route') return showSelection(state, true);
  const bounds = pinBounds(state.pins);
  if (bounds) state.view?.fit(bounds);
}
/** The map shares a column with the sheet, so it must resize when the sheet does. */
function watchSize(page: Document, parts: Parts, state: PanelState): (() => void) | null {
  const Observer = page.defaultView?.ResizeObserver;
  if (!Observer) return null;
  const observer = new Observer(() => {
    try {
      state.view?.refresh();
      reframe(state);
    } catch {
      // A resize must never surface as an error.
    }
  });
  observer.observe(parts.canvas);
  return () => observer.disconnect();
}
async function loadView(page: Document, parts: Parts, state: PanelState, options: RouteMapOptions) {
  showFailure(parts, false);
  options.onStatus?.('loading');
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
    state.stopResize ??= watchSize(page, parts, state);
    options.onStatus?.('ready');
  } catch {
    fail(parts, state);
    options.onStatus?.('failed');
  }
}
/** Drop the broken map, say so. The page is reloaded to try again (R25). Never throws (spec 7 R37). */
function fail(parts: Parts, state: PanelState) {
  try {
    state.view?.destroy();
  } catch {
    // Already broken.
  }
  state.view = null;
  showFailure(parts, true);
}
function guard(parts: Parts, state: PanelState, options: RouteMapOptions, action: () => void) {
  try {
    action();
  } catch {
    fail(parts, state);
    options.onStatus?.('failed');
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
    stopResize: null,
    framed: 'pins',
  };
  const start = () => loadView(page, parts, state, options);
  start();
  const guarded = (action: () => void) => guard(parts, state, options, action);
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
      if (fit) state.framed = 'route';
      guarded(() => showSelection(state, fit));
    },
    stop() {
      state.stopped = true;
      state.stopResize?.();
      state.view?.destroy();
      state.view = null;
    },
  };
}
