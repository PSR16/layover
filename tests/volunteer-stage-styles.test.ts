import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
/* Spec 7 Task 5 (R8, R14, R25, R35): layout rules that can be read from the CSS. */
const css = readFileSync(new URL('../src/styles/components.css', import.meta.url), 'utf8');
/** The text of the first `@media (query) {` block, up to its matching close. */
function media(query: string): string {
  const start = css.indexOf(`@media (${query}) {`);
  expect(start).toBeGreaterThan(-1);
  let depth = 0;
  for (let index = css.indexOf('{', start); index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    if (css[index] === '}') depth -= 1;
    if (depth === 0) return css.slice(start, index + 1);
  }
  return '';
}
const NOT_FAILED = ".volunteer-stage:not([data-map='failed'])";
describe('phone stage', () => {
  it('fills the screen under the header and keeps the map flexible', () => {
    expect(css).toContain("#app:has(.volunteer-stage:not([data-map='failed']))");
    expect(css).toMatch(/height: 100dvh/);
    expect(css).toMatch(/section\[aria-label='Route map'\] \{\s*flex: 1 1 0;\s*min-height: 0;/);
  });
  it('keeps the sheet in the flow so it cannot cover the map credit', () => {
    const sheetRules = css.match(/(^|\n)[^\n{}]*\.sheet(\[[^\]]*\])? \{[^}]*\}/g) ?? [];
    expect(sheetRules.length).toBeGreaterThan(3);
    for (const rule of sheetRules) expect(rule).not.toMatch(/position: (sticky|fixed|absolute)/);
  });
  it('caps the sheet heights and handles them below 64rem', () => {
    const narrow = media('max-width: 63.99rem');
    expect(narrow).toContain('max-height: clamp(17rem, 34dvh, 45dvh)');
    expect(narrow).toContain('60dvh');
    expect(narrow).toContain('88dvh');
    expect(narrow).toContain('.route-row:not(.route-row-selected)');
  });
});
describe('wide layout', () => {
  const wide = media('min-width: 64rem');
  it('is a two column grid with the map on the left', () => {
    expect(wide).toContain('display: grid');
    expect(wide).toContain('grid-template-columns: minmax(0, 1.2fr) minmax(24rem, 1fr)');
    expect(wide).toContain('grid-row: 1 / span 2');
  });
  it('hides the handle and shows every row', () => {
    expect(wide).toContain(`${NOT_FAILED} .sheet-handle {\n    display: none`);
    expect(css.slice(css.indexOf('@media (min-width: 48rem) {\n  .sheet {'))).not.toContain(
      '.sheet-handle',
    );
    // The row-hiding rules only live in the narrow block.
    expect(wide).not.toContain('.route-row:not');
  });
});
describe('map failed', () => {
  it('drops the handle, the caps and the fixed height', () => {
    expect(css).toContain(".volunteer-stage[data-map='failed'] .sheet-handle {\n  display: none");
    expect(css).toContain(
      ".volunteer-stage[data-map='failed'] .sheet-body {\n  padding: 0;\n  overflow: visible",
    );
    for (const selector of ['#app:has(', '.app-main.volunteer-stage:']) {
      const start = css.indexOf(selector);
      expect(css.slice(start, css.indexOf('{', start))).toContain(":not([data-map='failed'])");
    }
  });
});
/* Spec 7 Task 6: polish rules readable from the CSS. */
describe('polish', () => {
  it('puts Night details on the answer row so the bar stays short', () => {
    const bar = media('min-width: 24rem) and (max-width: 63.99rem');
    expect(bar).toContain('.night-details > summary');
    expect(bar).toContain('position: absolute');
    const tiny = media('max-width: 23.99rem');
    expect(tiny).toContain('.night-details > summary');
    expect(tiny).toContain('.night-risk-label');
  });
  it('gives a short phone a smaller map strip without zoom buttons, and a one line header', () => {
    const short = media('max-height: 40rem) and (max-width: 63.99rem');
    expect(short).toContain('min-height: 6rem');
    expect(short).toContain('display: none');
    expect(media('min-width: 23rem')).toContain('.app-header');
  });
  it('rounds the top of the sheet', () => {
    expect(media('max-width: 63.99rem')).toMatch(/border-radius: calc\(var\(--radius\) \* 2\)/);
  });
});
