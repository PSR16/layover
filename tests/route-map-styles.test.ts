import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
/* Spec 7 Task 3 (R10, R16, R29): rules about the map pins that can be read from the CSS. */
describe('route map styles', () => {
  const css = readFileSync(new URL('../src/styles/components.css', import.meta.url), 'utf8');
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    return css.slice(start, css.indexOf('}', start));
  };
  it('makes the selected pin bigger and heavier, not only a different colour', () => {
    const base = block('.route-map-canvas .map-marker');
    const selected = block('.route-map-canvas .map-marker-selected');
    expect(base).toContain('2px');
    expect(selected).toContain('3px solid var(--color-text)');
    expect(selected).toMatch(/min-width: calc\(var\(--control-min-size\) \+/);
    expect(selected).toMatch(/min-height: calc\(var\(--control-min-size\) \+/);
  });
  it('keeps pins at least 44 px and darkens only the tile pane', () => {
    expect(block('.map-marker')).toContain('min-width: var(--control-min-size)');
    expect(block('.map-marker')).toContain('min-height: var(--control-min-size)');
    expect(block('.route-map-canvas .leaflet-tile-pane')).toContain('filter: var(--tile-filter)');
  });
  /* Spec 7 Task 6: the polish rules that can be read from the CSS. */
  it('keeps amber for the claim button: selected pin, row and path use the light text colour', () => {
    expect(block('.route-map-canvas .route-path')).toContain('stroke: var(--color-text)');
    expect(block('.route-row-selected')).toContain('var(--color-text)');
    expect(block('.route-map-canvas .map-marker-selected')).not.toContain('accent');
  });
  it('restyles Leaflet zoom buttons to the navy theme at 44 px and hides the flag picture', () => {
    const zoom = block('.route-map-canvas.leaflet-container .leaflet-control-zoom.leaflet-bar a');
    expect(zoom).toContain('width: var(--control-min-size)');
    expect(zoom).toContain('height: var(--control-min-size)');
    expect(zoom).toContain('background: var(--color-surface-raised)');
    expect(css).toMatch(/\.leaflet-attribution-flag \{\s*display: none !important/);
  });
  it('draws the sheet grabber with a border and keeps the handle label on the left', () => {
    const grip = block('.sheet-grip');
    expect(grip).toContain('border-top: 4px solid');
    expect(grip).toContain('height: 0');
    expect(block('.sheet-handle')).not.toContain('space-between');
  });
});
