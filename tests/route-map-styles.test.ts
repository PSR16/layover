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
    expect(selected).toContain('3px solid var(--color-accent)');
    expect(selected).toMatch(/min-width: calc\(var\(--control-min-size\) \+/);
    expect(selected).toMatch(/min-height: calc\(var\(--control-min-size\) \+/);
  });
  it('keeps pins at least 44 px and darkens only the tile pane', () => {
    expect(block('.map-marker')).toContain('min-width: var(--control-min-size)');
    expect(block('.map-marker')).toContain('min-height: var(--control-min-size)');
    expect(block('.route-map-canvas .leaflet-tile-pane')).toContain('filter: var(--tile-filter)');
  });
});
