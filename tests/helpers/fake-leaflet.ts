/** A tiny stand-in for Leaflet that records what the map code asked for. No network, no layout. */
export function createFakeLeaflet() {
  const calls = {
    mapOptions: null as Record<string, unknown> | null,
    tileUrl: '',
    tileOptions: null as Record<string, unknown> | null,
    markers: [] as { position: number[]; button: HTMLElement }[],
    fitBounds: [] as unknown[],
    panTo: [] as unknown[],
    removed: false,
    invalidated: 0,
    paths: [] as { points: number[][]; removed: boolean }[],
    tileHandlers: {} as Record<string, () => void>,
  };
  const group = {
    addTo: () => group,
    remove: () => undefined,
    clearLayers() {
      calls.markers.length = 0;
    },
  };
  const leaflet = {
    map(_element: HTMLElement, options: Record<string, unknown>) {
      calls.mapOptions = options;
      return {
        setView: () => undefined,
        fitBounds: (...args: unknown[]) => calls.fitBounds.push(args),
        panTo: (...args: unknown[]) => calls.panTo.push(args),
        invalidateSize: () => calls.invalidated++,
        remove: () => {
          calls.removed = true;
        },
      };
    },
    tileLayer(url: string, options: Record<string, unknown>) {
      calls.tileUrl = url;
      calls.tileOptions = options;
      const tiles = {
        addTo: () => tiles,
        remove: () => undefined,
        // eslint-disable-next-line id-length -- Leaflet's own method name
        on(eventName: string, handler: () => void) {
          calls.tileHandlers[eventName] = handler;
          return tiles;
        },
      };
      return tiles;
    },
    polyline(points: number[][]) {
      const record = { points, removed: false };
      const layer = {
        addTo: () => {
          calls.paths.push(record);
          return layer;
        },
        remove: () => {
          record.removed = true;
        },
      };
      return layer;
    },
    layerGroup: () => group,
    divIcon: (options: Record<string, unknown>) => options,
    marker(position: number[], options: { icon: { html: HTMLElement } }) {
      const layer = {
        addTo(target: unknown) {
          if (target === group) {
            calls.markers.push({ position, button: options.icon.html });
          }
          return layer;
        },
        remove: () => undefined,
      };
      return layer;
    },
  };
  return { leaflet, calls };
}

/** A loader for tests that mount the volunteer view and do not care about the map. */
export const fakeLeafletLoader = async () => createFakeLeaflet().leaflet as never;
