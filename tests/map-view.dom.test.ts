// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { createMapView } from '../src/map/map-view.ts';
import { TILE_ATTRIBUTION, TILE_URL, chooseTiles } from '../src/config/map.ts';
import { createFakeLeaflet } from './helpers/fake-leaflet.ts';
const specs = [
  {
    id: 'a',
    latitude: 41.8,
    longitude: -87.6,
    level: 'high',
    text: 'High',
    label: 'Alpha, high risk',
  },
  {
    id: 'b',
    latitude: 41.9,
    longitude: -87.7,
    level: 'elevated',
    text: 'Elevated',
    label: 'Beta, elevated risk',
  },
] as const;
let container: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<div id="map"></div>';
  container = document.querySelector('#map')!;
});
function mount(reducedMotion = false, onSelect: (id: string) => void = () => undefined) {
  const fake = createFakeLeaflet();
  const view = createMapView({
    leaflet: fake.leaflet as never,
    container,
    center: [41.88, -87.63],
    reducedMotion,
    onSelect,
  });
  return { ...fake, view };
}
describe('map view', () => {
  it('uses OpenStreetMap tiles with the attribution switched on', () => {
    const { calls } = mount();
    expect(calls.tileUrl).toBe(TILE_URL);
    expect(calls.tileOptions?.attribution).toBe(TILE_ATTRIBUTION);
    expect(TILE_ATTRIBUTION).toContain('OpenStreetMap');
    expect(calls.mapOptions?.attributionControl).toBe(true);
  });
  it('shows the risk word as text on every marker, with a spoken label', () => {
    const { view, calls } = mount();
    view.setMarkers([...specs]);
    expect(calls.markers.map((marker) => marker.button.textContent)).toEqual(['High', 'Elevated']);
    expect(calls.markers[0].button.getAttribute('aria-label')).toBe('Alpha, high risk');
    expect(calls.fitBounds).toHaveLength(1);
  });
  it('reports the place when a marker is pressed', () => {
    const pressed: string[] = [];
    const { view, calls } = mount(false, (id) => void pressed.push(id));
    view.setMarkers([...specs]);
    calls.markers[1].button.click();
    expect(pressed).toEqual(['b']);
  });
  it('marks the selected marker and pans to it', () => {
    const { view, calls } = mount();
    view.setMarkers([...specs]);
    view.select('b');
    expect(calls.markers[1].button.classList.contains('map-marker-selected')).toBe(true);
    expect(calls.markers[0].button.classList.contains('map-marker-selected')).toBe(false);
    expect(calls.panTo).toHaveLength(1);
  });
  it('keeps the selection when markers are replaced', () => {
    const { view, calls } = mount();
    view.select('a');
    view.setMarkers([...specs]);
    expect(calls.markers[0].button.getAttribute('aria-pressed')).toBe('true');
  });
  it('turns animation off for reduced motion, and on otherwise', () => {
    const reduced = mount(true);
    expect(reduced.calls.mapOptions).toMatchObject({ zoomAnimation: false, fadeAnimation: false });
    reduced.view.setMarkers([...specs]);
    reduced.view.select('a');
    expect(JSON.stringify(reduced.calls.fitBounds[0])).toContain('"animate":false');
    expect(JSON.stringify(reduced.calls.panTo[0])).toContain('"animate":false');
    expect(mount(false).calls.mapOptions).toMatchObject({ zoomAnimation: true });
  });
  it('removes the map when destroyed', () => {
    const { view, calls } = mount();
    view.destroy();
    expect(calls.removed).toBe(true);
  });
});
describe('map view, route additions (spec 7 R11, R13, R25a)', () => {
  it('draws one path at a time and removes it with null', () => {
    const { calls, view } = mount();
    view.setPath([
      [41.8, -87.6],
      [41.81, -87.61],
    ]);
    view.setPath([
      [41.9, -87.7],
      [41.91, -87.71],
    ]);
    expect(calls.paths.map((path) => path.removed)).toEqual([true, false]);
    view.setPath(null);
    expect(calls.paths.every((path) => path.removed)).toBe(true);
  });
  it('fits bounds without animation under reduced motion', () => {
    const { calls, view } = mount(true);
    view.fit([
      [41.8, -87.7],
      [41.9, -87.6],
    ]);
    expect(calls.fitBounds.at(-1)).toEqual([
      [
        [41.8, -87.7],
        [41.9, -87.6],
      ],
      { animate: false, padding: [64, 64] },
    ]);
  });
  it('can redraw markers and select without moving the view', () => {
    const { calls, view } = mount();
    view.setMarkers([...specs], { fit: false });
    view.select('a', { pan: false });
    expect(calls.fitBounds).toHaveLength(0);
    expect(calls.panTo).toHaveLength(0);
  });
  it('reports tile errors once, on the third', () => {
    const fake = createFakeLeaflet();
    let reported = 0;
    createMapView({
      leaflet: fake.leaflet as never,
      container,
      center: [41.88, -87.63],
      reducedMotion: false,
      onSelect: () => undefined,
      onTileErrors: () => (reported += 1),
    });
    for (let count = 0; count < 5; count += 1) fake.calls.tileHandlers.tileerror();
    expect(reported).toBe(1);
  });
});
/* Spec 7 Task 6: pins that overlap are moved apart, and a short map gets less padding. */
describe('map view polish', () => {
  function mountWithPoints(points: Record<string, { x: number; y: number }>) {
    const fake = createFakeLeaflet();
    const base = fake.leaflet.map;
    fake.leaflet.map = (element: HTMLElement, options: Record<string, unknown>) => ({
      ...base(element, options),
      latLngToContainerPoint: (position: number[]) => points[String(position[0])],
    });
    const view = createMapView({
      leaflet: fake.leaflet as never,
      container,
      center: [41.88, -87.63],
      reducedMotion: false,
      onSelect: () => undefined,
    });
    return { ...fake, view };
  }
  it('moves the lower of two overlapping pins down and leaves the selected one', () => {
    const { view, calls } = mountWithPoints({
      '41.8': { x: 100, y: 100 },
      '41.9': { x: 110, y: 110 },
    });
    view.select('b', { pan: false });
    view.setMarkers([...specs]);
    const [first, second] = calls.markers.map((marker) =>
      marker.button.style.getPropertyValue('--pin-shift'),
    );
    expect(second).toBe('0px');
    expect(Number.parseFloat(first)).toBeGreaterThan(0);
  });
  it('leaves pins alone when they are far apart or the map cannot say where they are', () => {
    const apart = mountWithPoints({ '41.8': { x: 0, y: 0 }, '41.9': { x: 300, y: 300 } });
    apart.view.setMarkers([...specs]);
    for (const marker of apart.calls.markers) {
      expect(marker.button.style.getPropertyValue('--pin-shift')).toBe('0px');
    }
    const plain = mount();
    plain.view.setMarkers([...specs]);
    expect(plain.calls.markers[0].button.style.getPropertyValue('--pin-shift')).toBe('');
  });
  it('uses less padding above and below on a short map', () => {
    const { view, calls } = mount();
    Object.defineProperty(container, 'clientHeight', { value: 200 });
    view.fit([
      [41.8, -87.7],
      [41.9, -87.6],
    ]);
    const options = calls.fitBounds.at(-1) as [unknown, Record<string, number[]>];
    expect(options[1].paddingTopLeft).toEqual([64, 60]);
    expect(options[1].paddingBottomRight[1]).toBe(60 + 40 + 32);
  });
  it('keeps no spare room on a strip under 160 px', () => {
    const { view, calls } = mount();
    Object.defineProperty(container, 'clientHeight', { value: 100 });
    view.fit([
      [41.8, -87.7],
      [41.9, -87.6],
    ]);
    const options = calls.fitBounds.at(-1) as [unknown, Record<string, number[]>];
    expect(options[1].paddingBottomRight).toEqual([64, 28]);
  });
  it('keeps room under the pins for the credit, measured when it is on the page', () => {
    const { view, calls } = mount();
    Object.defineProperty(container, 'clientHeight', { value: 338 });
    const credit = document.createElement('div');
    credit.className = 'leaflet-control-attribution';
    Object.defineProperty(credit, 'offsetHeight', { value: 50 });
    container.append(credit);
    view.fit([
      [41.8, -87.7],
      [41.9, -87.6],
    ]);
    const options = calls.fitBounds.at(-1) as [unknown, Record<string, number[]>];
    // 64 beside the pins, 40 for pins moved apart, 50 for the credit.
    expect(options[1].paddingBottomRight[1]).toBe(64 + 40 + 50);
  });
});
describe('tile choice', () => {
  it('uses OpenStreetMap without a key and CARTO light or dark with one', () => {
    expect(chooseTiles(false).provider).toBe('osm');
    expect(chooseTiles(true, '  ').url).toBe(TILE_URL);
    expect(chooseTiles(false, 'abc').url).toContain('light_all');
    expect(chooseTiles(true, 'abc').url).toContain('dark_all/{z}/{x}/{y}{r}.png?key=abc');
    expect(chooseTiles(false, 'a b').url).toContain('key=a%20b');
    expect(chooseTiles(false, 'abc').attribution).toContain('CARTO');
    expect(chooseTiles(false, 'abc').attribution).toContain('OpenStreetMap');
  });
});
