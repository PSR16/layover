/**
 * Map settings in one place (spec 2 R21, design risk 5). The public OpenStreetMap tile server is
 * for light use, which fits a demo. A busier deploy changes TILE_URL to another provider.
 * The attribution text is required by the OpenStreetMap tile usage policy.
 */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MAX_ZOOM = 19;
export const FALLBACK_ZOOM = 12;
/**
 * Makes the public tiles dark so the map matches the night theme (spec 7 R16). Applied to the
 * tile pane only, through the --tile-filter custom property, so pins and attribution keep their
 * contrast.
 */
export const TILE_DARK_FILTER =
  'invert(1) hue-rotate(180deg) grayscale(0.85) brightness(0.62) contrast(0.7)';
/** How many failed tiles before the map says so (spec 7 R25a). */
export const TILE_ERROR_LIMIT = 3;
