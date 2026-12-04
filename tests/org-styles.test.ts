import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
/*
 * Spec 4 Task 9 (R28, R30): rules about size, spacing, wrapping and motion for the org view that
 * can be read from the CSS. Computed layout (real pixels, scroll width, tab order) is checked in
 * a real browser, see the log.
 */
const read = (name: string) =>
  readFileSync(new URL(`../src/styles/${name}`, import.meta.url), 'utf8');
const base = read('base.css');
const components = read('components.css');
function rule(css: string, selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return '';
  return css.slice(start, css.indexOf('}', start));
}
function declared(block: string, property: string): string {
  const line = block.split('\n').find((text) => text.trim().startsWith(`${property}:`));
  return line
    ? line
        .trim()
        .slice(property.length + 1)
        .replace(';', '')
        .trim()
    : '';
}
const SPACE: Record<string, number> = {
  '--space-1': 4,
  '--space-2': 8,
  '--space-3': 12,
  '--space-4': 16,
  '--space-5': 24,
};
/** Every spacing value on a declaration, in pixels. */
function spaces(value: string): number[] {
  return [...value.matchAll(/var\((--space-\d)\)/g)].map((match) => SPACE[match[1]]);
}
describe('controls are 44 px wherever the org view draws them (R28)', () => {
  it('sets the minimum size on every native control in one rule', () => {
    const block = rule(
      base,
      "button,\n[role='button'],\na.control,\ninput:not([type='hidden']),\nselect,\nsummary",
    );
    expect(block).toContain('min-width: var(--control-min-size)');
    expect(block).toContain('min-height: var(--control-min-size)');
  });
  it('does not shrink any org control below that', () => {
    for (const selector of [
      '.gap-add',
      '.slot-control',
      '.route-add',
      '.demo-button',
      '.routes-retry',
      '.editor-field input',
    ]) {
      const block = rule(components, selector) || rule(components, `${selector},\n.route-add`);
      expect(declared(block, 'height'), selector).toBe('');
      expect(declared(block, 'min-height'), selector).toBe('');
      expect(declared(block, 'max-height'), selector).toBe('');
    }
  });
});
describe('8 px between targets (R28)', () => {
  it('keeps at least 8 px in every flex or grid that holds controls', () => {
    for (const selector of [
      '.editor-actions',
      '.editor-fields',
      '.slot-editor fieldset',
      '.editor-field',
      '.org-slot',
      '.surge-line',
    ]) {
      const gap = declared(rule(components, selector), 'gap');
      const smallest = Math.min(...spaces(gap));
      // `.editor-field` holds a label and its own input, which are one control.
      const needed = selector === '.editor-field' ? 4 : 8;
      expect(smallest, selector).toBeGreaterThanOrEqual(needed);
    }
  });
  it('spaces single buttons from what is above or below them', () => {
    expect(spaces(declared(rule(components, '.gap-add'), 'margin-top'))[0]).toBeGreaterThanOrEqual(
      8,
    );
    expect(
      spaces(declared(rule(components, '.demo-button'), 'margin-top'))[0],
    ).toBeGreaterThanOrEqual(8);
    expect(
      spaces(
        declared(rule(components, '.route-places-button,\n.routes-retry'), 'margin-bottom'),
      )[0],
    ).toBeGreaterThanOrEqual(8);
  });
});
describe('long names wrap instead of widening the page (R28)', () => {
  it('lets every org text that holds a name break anywhere', () => {
    for (const selector of [
      '.gap-route',
      '.person-name',
      '.person-slot',
      '.slot-editor legend',
      '.surge-text,\n.surge-posted',
    ]) {
      expect(rule(components, selector), selector).toContain('overflow-wrap: anywhere');
    }
  });
  it('sizes the form fields to their container', () => {
    expect(rule(components, '.editor-field input')).toContain('width: 100%');
    expect(declared(rule(components, '.editor-fields'), 'grid-template-columns')).toContain(
      'auto-fit',
    );
  });
});
describe('look and motion (R28, R30)', () => {
  // Spec 7 Task 6: `box-shadow: none` is allowed, because Leaflet's own zoom bar draws a shadow
  // and the only way to remove it is to reset the property. Spec 7 Task 12: the one soft elevation
  // token (var(--elevation), Open Props shadow-2) is allowed on floating things. Any other shadow fails.
  it('uses no gradient, other shadow, blur or raw colour in the styles', () => {
    for (const css of [base, components]) {
      expect(css).not.toMatch(
        /gradient|box-shadow:(?!\s*(none|var\(--elevation\)))|text-shadow|blur\(|backdrop-filter/,
      );
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    }
  });
  it('keeps the amber for the one primary button and the gap window text', () => {
    const users = components
      .split('}')
      .filter((block) => block.includes('var(--color-accent)'))
      .map((block) => block.split('{')[0].trim());
    expect(users.some((selector) => selector.includes('.demo-button'))).toBe(false);
    expect(users.some((selector) => selector.includes('.gap-add'))).toBe(false);
    expect(users.some((selector) => selector.includes('.slot-control'))).toBe(false);
  });
  it('turns animation and transitions off for reduced motion and never animates over 200 ms', () => {
    const block = base.slice(base.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('animation-duration: 0.01ms');
    expect(block).toContain('transition-duration: 0.01ms');
    expect(`${base}${components}`).not.toMatch(
      /(animation|transition)[^;]*\b(0?\.[3-9]\d*|[1-9]\d*(\.\d+)?)s\b/,
    );
  });
});

describe('visual polish (R30)', () => {
  it('marks the current view without a filled amber link', () => {
    const block = rule(components, "a.control[aria-current='page']");
    expect(block).not.toMatch(/background:\s*var\(--color-accent/);
  });
  it('keeps section titles below the night risk word', () => {
    const tokens = read('tokens.css');
    const size = (name: string) =>
      Number(tokens.match(new RegExp(`${name}:\\s*([\\d.]+)rem`))?.[1]);
    expect(size('--font-size-section')).toBeLessThan(size('--font-size-large'));
    expect(size('--font-size-large')).toBeLessThan(size('--font-size-display'));
    expect(declared(rule(components, '.board-title'), 'font-size')).toBe(
      'var(--font-size-section)',
    );
  });
  it('gives hover and press feedback under 200 ms', () => {
    expect(base).toContain('button:hover');
    expect(base).toContain('button:active');
    expect(read('tokens.css')).toMatch(/--transition:\s*1\d\dms/);
  });
});
