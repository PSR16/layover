/**
 * The Leaflet map (spec 2 R21, R22, R25, R26, R27). The Leaflet module is passed in, so the app
 * loads it on demand and tests give it a fake. OpenStreetMap tiles with the attribution always
 * on, text markers that show the risk word, and no animation when the user asked for less motion.
 * Marker text is set with textContent, never as markup.
 */
import { FALLBACK_ZOOM, MAX_ZOOM, chooseTiles, TILE_ERROR_LIMIT } from '../config/map.ts';
import { spreadPins, type PinBox } from '../lib/pin-spread.ts';
import { markerBounds, type MapBounds, type MarkerSpec } from '../lib/map-markers.ts';
import type { LatLng, LeafletLayer, LeafletMap, LeafletModule } from './leaflet-types.ts';
export interface MapViewOptions {
  leaflet: LeafletModule;
  container: HTMLElement;
  /** Where the map opens before any marker exists. */
  center: LatLng;
  reducedMotion: boolean;
  onSelect: (id: string) => void;
  /** Called once when TILE_ERROR_LIMIT tiles have failed to load. */
  onTileErrors?: () => void;
}
export interface MapView {
  /** Draw the markers. Fits the view to them unless `fit` is false. */
  setMarkers: (specs: MarkerSpec[], options?: { fit?: boolean }) => void;
  /** Mark one place as selected and pan to it unless `pan` is false, or clear with null. */
  select: (id: string | null, options?: { pan?: boolean }) => void;
  /** Draw one line, replacing the last one, or remove it with null (spec 7 R11). */
  setPath: (points: [number, number][] | null) => void;
  /** Fit the view to the bounds. Does not animate under reduced motion (spec 7 R13). */
  fit: (bounds: MapBounds) => void;
  /** Call after the container changes size or is shown again. */
  refresh: () => void;
  destroy: () => void;
}
function createMarkerButton(page: Document, spec: MarkerSpec, onSelect: (id: string) => void) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = `map-marker risk-${spec.level}`;
  button.textContent = spec.text;
  button.setAttribute('aria-label', spec.label);
  button.addEventListener('click', () => onSelect(spec.id));
  return button;
}
function watchTileErrors(tiles: LeafletLayer, onTileErrors: (() => void) | undefined) {
  let failed = 0;
  tiles.on?.('tileerror', () => {
    failed += 1;
    if (failed === TILE_ERROR_LIMIT) onTileErrors?.();
  });
}
function createMap(options: MapViewOptions): LeafletMap {
  const { leaflet, container, center, reducedMotion } = options;
  const map = leaflet.map(container, {
    zoomControl: true,
    attributionControl: true,
    keyboard: true,
    zoomAnimation: !reducedMotion,
    fadeAnimation: !reducedMotion,
    markerZoomAnimation: !reducedMotion,
    inertia: !reducedMotion,
  });
  map.setView(center, FALLBACK_ZOOM, { animate: false });
  const dark = container.ownerDocument.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  const choice = chooseTiles(Boolean(dark?.matches), import.meta.env.VITE_CARTO_API_KEY);
  container.dataset.tiles = choice.provider;
  const tiles = leaflet.tileLayer(choice.url, {
    attribution: choice.attribution,
    maxZoom: MAX_ZOOM,
    ...(choice.subdomains ? { subdomains: choice.subdomains } : {}),
  });
  tiles.addTo(map);
  watchTileErrors(tiles, options.onTileErrors);
  return map;
}
const MARKER_SIZE = 44;
const PATH_STYLE = { className: 'route-path', weight: 4, opacity: 0.9, interactive: false };
const FIT_PADDING_PIXELS = 64;
const MIN_FIT_PADDING_PIXELS = 30;
const SHORT_MAP_SHARE = 0.3;
/** Extra room under the pins: overlapping pins are moved down, and the credit sits at the bottom. */
const SPREAD_ROOM_PIXELS = 40;
/** Below this height the map is a strip: no room is kept for moved pins. */
const TINY_MAP_PIXELS = 160;
const TINY_PADDING = 28;
/** The credit sits in the bottom corner; this is its height when it has not been measured yet. */
const ATTRIBUTION_ROOM_PIXELS = 32;
interface FitSpace {
  padding?: LatLng;
  paddingTopLeft?: LatLng;
  paddingBottomRight?: LatLng;
}
function attributionRoom(container: HTMLElement): number {
  const credit = container.querySelector<HTMLElement>('.leaflet-control-attribution');
  return credit?.offsetHeight || ATTRIBUTION_ROOM_PIXELS;
}
/**
 * Room around the pins: 64 px, less on a short map strip so the pins still fit inside it. The
 * bottom also keeps room for pins moved down apart and for the credit, so no pin sits under it.
 */
function fitPadding(container: HTMLElement): FitSpace {
  const space = fitPaddingBase(container);
  const inset = insetOf(container, '--map-inset-left');
  const top = insetOf(container, '--map-inset-top');
  if (!(inset || top) || !space.paddingTopLeft) return space;
  const [left, above] = space.paddingTopLeft;
  return { ...space, paddingTopLeft: [left + inset, above + top] };
}
/**
 * A floating panel covers the map's left edge on a wide screen, and the night chip covers its top
 * edge on a phone. CSS says how far (--map-inset-left, --map-inset-top).
 */
function insetOf(container: HTMLElement, name: string): number {
  const view = container.ownerDocument.defaultView;
  const value = view?.getComputedStyle?.(container).getPropertyValue(name) ?? '';
  const pixels = Number.parseFloat(value);
  return Number.isFinite(pixels) ? pixels : 0;
}
function fitPaddingBase(container: HTMLElement): FitSpace {
  const height = container.clientHeight;
  if (!height) return { padding: [FIT_PADDING_PIXELS, FIT_PADDING_PIXELS] };
  if (height < TINY_MAP_PIXELS) {
    return {
      paddingTopLeft: [FIT_PADDING_PIXELS, TINY_PADDING],
      paddingBottomRight: [FIT_PADDING_PIXELS, TINY_PADDING],
    };
  }
  const vertical = Math.round(height * SHORT_MAP_SHARE);
  const side = Math.min(FIT_PADDING_PIXELS, Math.max(MIN_FIT_PADDING_PIXELS, vertical));
  return {
    paddingTopLeft: [FIT_PADDING_PIXELS, side],
    paddingBottomRight: [
      FIT_PADDING_PIXELS,
      side + SPREAD_ROOM_PIXELS + attributionRoom(container),
    ],
  };
}
interface Layers {
  group: LeafletLayer & { clearLayers: () => void };
  buttons: Map<string, HTMLButtonElement>;
  positions: Map<string, LatLng>;
}
function addMarker(options: MapViewOptions, layers: Layers, spec: MarkerSpec) {
  const { leaflet, container, onSelect } = options;
  const button = createMarkerButton(container.ownerDocument, spec, onSelect);
  const icon = leaflet.divIcon({
    html: button,
    className: 'map-marker-icon',
    iconSize: [MARKER_SIZE, MARKER_SIZE],
  });
  const position: LatLng = [spec.latitude, spec.longitude];
  leaflet.marker(position, { icon, keyboard: false }).addTo(layers.group);
  layers.buttons.set(spec.id, button);
  layers.positions.set(spec.id, position);
}
function markSelected(layers: Layers, selectedId: string | null) {
  for (const [id, button] of layers.buttons) {
    button.classList.toggle('map-marker-selected', id === selectedId);
    button.setAttribute('aria-pressed', String(id === selectedId));
  }
}
const DEFAULT_PIN_WIDTH = 140;
/** Pins that would sit on top of each other are moved down apart (R9 keeps the labels). */
function spreadMarkers(map: LeafletMap, layers: Layers, selectedId: string | null) {
  if (!map.latLngToContainerPoint) return;
  const boxes: PinBox[] = [];
  for (const [id, button] of layers.buttons) {
    const position = layers.positions.get(id);
    if (!position) continue;
    const point = map.latLngToContainerPoint(position);
    boxes.push({
      id,
      x: point.x,
      y: point.y,
      width: button.offsetWidth || DEFAULT_PIN_WIDTH,
      height: button.offsetHeight || MARKER_SIZE,
    });
  }
  const shifts = spreadPins(boxes, selectedId);
  for (const [id, button] of layers.buttons) {
    button.style.setProperty('--pin-shift', `${shifts.get(id) ?? 0}px`);
  }
}
/** One line at a time: each call replaces the last, null removes it. */
function createPathDrawer(leaflet: LeafletModule, map: LeafletMap) {
  let path: LeafletLayer | null = null;
  return (points: [number, number][] | null) => {
    path?.remove();
    path = points ? leaflet.polyline(points, PATH_STYLE) : null;
    path?.addTo(map);
  };
}
function createLayers(leaflet: LeafletModule, map: LeafletMap): Layers {
  const layers: Layers = { group: leaflet.layerGroup(), buttons: new Map(), positions: new Map() };
  layers.group.addTo(map);
  return layers;
}
export function createMapView(options: MapViewOptions): MapView {
  const animate = !options.reducedMotion;
  const map = createMap(options);
  const layers = createLayers(options.leaflet, map);
  let selectedId: string | null = null;
  const respread = () => spreadMarkers(map, layers, selectedId);
  map.on?.('zoomend', respread);
  const setPath = createPathDrawer(options.leaflet, map);
  return {
    setMarkers(specs, { fit = true } = {}) {
      layers.group.clearLayers();
      layers.buttons.clear();
      layers.positions.clear();
      for (const spec of specs) addMarker(options, layers, spec);
      const bounds = markerBounds(specs);
      if (bounds && fit) {
        map.fitBounds(bounds, { animate, ...fitPadding(options.container) });
      }
      markSelected(layers, selectedId);
      respread();
    },
    select(id, { pan = true } = {}) {
      selectedId = id;
      markSelected(layers, id);
      respread();
      const position = id === null ? undefined : layers.positions.get(id);
      if (position && pan) {
        map.panTo(position, { animate });
      }
    },
    setPath,
    fit(bounds) {
      map.fitBounds(bounds, { animate, ...fitPadding(options.container) });
    },
    refresh: () => map.invalidateSize(),
    destroy: () => map.remove(),
  };
}
