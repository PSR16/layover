import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
/*
 * Spec 3 Task 11 (R48, R49): rules about size, spacing and motion that can be read from the CSS.
 * Computed layout (real pixels, wrapping, scroll width) is checked in a real browser, see the log.
 */
const read = (name: string) =>
  readFileSync(new URL(`../src/styles/${name}`, import.meta.url), 'utf8');
const base = read('base.css');
const components = read('components.css');
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) return '';
  return css.slice(start, css.indexOf('}', start));
}
/** The value of one declaration in a rule, or an empty string. */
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
function pixels(value: string): number {
  const space = {
    '--space-1': 4,
    '--space-2': 8,
    '--space-3': 12,
    '--space-4': 16,
    '--space-5': 24,
  };
  const token = /var\((--space-\d)\)/.exec(value);
  if (token) return space[token[1]];
  return Number.parseFloat(value);
}
/** Every duration (in seconds) on a transition or animation line. */
function motionDurations(css: string): number[] {
  const words = css
    .split('\n')
    .filter((line) => line.includes('transition') || line.includes('animation'))
    .flatMap((line) => line.replace(';', '').split(' '));
  const found: number[] = [];
  for (const word of words) {
    const value = Number.parseFloat(word);
    if (Number.isNaN(value) || !word.endsWith('s')) continue;
    found.push(word.endsWith('ms') ? value / 1000 : value);
  }
  return found;
}
describe('Trained checkbox', () => {
  it('has a 44 px tap target on the label and a normal-size box', () => {
    const label = rule(components, '.trained-box');
    expect(label).toContain('min-height: var(--control-min-size)');
    expect(label).toContain('min-width: var(--control-min-size)');
    const box = rule(components, ".trained-box input[type='checkbox']");
    const width = declared(box, 'width');
    expect(pixels(width)).toBeLessThanOrEqual(28);
    expect(box).toContain('min-width: 0');
    // Drawn with borders: native look off, amber fill when checked, never a picture.
    expect(box).toContain('appearance: none');
    expect(rule(components, ".trained-box input[type='checkbox']:checked")).toContain(
      'background: var(--color-accent)',
    );
  });
});
describe('spacing between controls (R48)', () => {
  it('keeps at least 8 px between slot lines, passes and form fields', () => {
    for (const selector of [
      '.slot-line',
      '.slot-lines',
      '.name-step',
      '.person-form',
      '.pass-list',
    ]) {
      const gap = declared(rule(components, selector), 'gap');
      const smallest = Math.min(
        ...[...gap.matchAll(/var\(--space-\d\)/g)].map((match) => pixels(match[0])),
      );
      expect(smallest, selector).toBeGreaterThanOrEqual(8);
    }
  });
  it('puts the claim action on its own line and spaces Release and Undo from what is above', () => {
    expect(rule(components, '.slot-action')).toContain('flex-basis: 100%');
    expect(rule(components, '.release-button,\n.undo-button')).toMatch(
      /margin-top: var\(--space-[3-5]\)/,
    );
  });
});
describe('credit links and the name step Details (R48)', () => {
  it('gives credit links a 44 px height and 8 px between them', () => {
    expect(rule(components, '.credits a')).toContain('min-height: var(--control-min-size)');
    expect(declared(rule(components, '.credits ul'), 'gap')).toBe('var(--space-2)');
  });
  it('puts 8 px between the Details summary and the Trained box', () => {
    expect(declared(rule(components, '.name-details'), 'gap')).toBe('var(--space-2)');
  });
});
describe('motion (R49)', () => {
  it('has no transition or animation over 200 ms anywhere', () => {
    for (const css of [base, components]) {
      for (const seconds of motionDurations(css)) expect(seconds).toBeLessThanOrEqual(0.2);
    }
  });
  it('switches smooth scrolling, animation and transitions off for reduced motion', () => {
    const block = base.slice(base.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('scroll-behavior: auto');
    expect(block).toContain('animation-duration: 0.01ms');
    expect(block).toContain('transition-duration: 0.01ms');
  });
  it('does not turn on smooth scrolling outside the reduced-motion guard', () => {
    const outside = (base + components).replace(/@media \(prefers-reduced-motion[\s\S]*$/, '');
    expect(outside).not.toContain('scroll-behavior: smooth');
  });
});
describe('layout at 320 px (R49)', () => {
  it('lets long names wrap instead of widening the page', () => {
    for (const selector of ['.route-name', '.pass-title', '.released-text']) {
      expect(rule(components, selector), selector).toContain('overflow-wrap: anywhere');
    }
  });
  it('sizes the name field to its container', () => {
    expect(rule(components, '.name-field input')).toContain('width: 100%');
  });
});
