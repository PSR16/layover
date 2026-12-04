/**
 * Map settings in one place (spec 2 R21, spec 7 R16). Without a key the map uses the public
 * OpenStreetMap tiles, softened (light) or darkened (night) by CSS, which fits a demo. CARTO
 * Positron and Dark Matter, also built on OpenStreetMap data, are cleaner but since August 2026
 * need a free API key (docs/data-sources.md). Set VITE_CARTO_API_KEY at build time to use them. The
 * key is a public tile key that ends up in the page, so it is never committed (.env is ignored).
 * Both attributions are required, and both are shown.
 */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const CARTO_ATTRIBUTION = `${TILE_ATTRIBUTION} &copy; <a href="https://carto.com/attributions">CARTO</a>`;
export const MAX_ZOOM = 19;
export const FALLBACK_ZOOM = 12;
/** How many failed tiles before the map says so (spec 7 R25a). */
export const TILE_ERROR_LIMIT = 3;
export interface TileChoice {
  url: string;
  attribution: string;
  /** 'osm' tiles are restyled by CSS; 'carto' tiles are already light or dark. */
  provider: 'osm' | 'carto';
  subdomains?: string;
}
/** Pure: which tiles to draw for the colour scheme and an optional CARTO key. */
export function chooseTiles(dark: boolean, cartoKey?: string): TileChoice {
  const key = cartoKey?.trim();
  if (!key) return { url: TILE_URL, attribution: TILE_ATTRIBUTION, provider: 'osm' };
  const style = dark ? 'dark_all' : 'light_all';
  return {
    url: `https://{s}.basemaps.cartocdn.com/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`,
    attribution: CARTO_ATTRIBUTION,
    provider: 'carto',
    subdomains: 'abcd',
  };
}
