import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const baseCss = readFileSync(new URL('../src/styles/base.css', import.meta.url), 'utf8');
const componentsCss = readFileSync(
  new URL('../src/styles/components.css', import.meta.url),
  'utf8',
);

function readTokens(css) {
  const tokens = {};
  for (const line of css.split('\n')) {
    const text = line.trim();
    const colon = text.indexOf(':');
    if (text.startsWith('--') && colon > 0 && text.includes(';')) {
      tokens[text.slice(0, colon)] = text.slice(colon + 1, text.indexOf(';')).trim();
    }
  }
  return tokens;
}
/** Light tokens are the first block (:root), dark tokens the prefers-color-scheme block. */
const darkStart = tokensCss.indexOf('@media (prefers-color-scheme: dark)');
const lightTokens = readTokens(tokensCss.slice(0, darkStart));
const darkTokens = { ...lightTokens, ...readTokens(tokensCss.slice(darkStart)) };
const THEMES = { light: lightTokens, dark: darkTokens };
/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex) {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [red, green, blue] = channels.map((value) =>
    value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast ratio between two colors, from 1 to 21. */
function contrast(tokens, firstName, secondName) {
  const [lighter, darker] = [luminance(tokens[firstName]), luminance(tokens[secondName])].sort(
    (first, second) => second - first,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

const SURFACES = ['--color-bg', '--color-surface', '--color-surface-raised'];
const TEXT_COLORS = [
  '--color-text',
  '--color-text-muted',
  '--color-accent-text',
  '--color-risk-low',
  '--color-risk-elevated',
  '--color-risk-high',
  '--color-sample',
];
const textPairs = SURFACES.flatMap((surface) => TEXT_COLORS.map((color) => [color, surface]));
const radixDirectory = new URL('../node_modules/@radix-ui/colors/', import.meta.url);
const radixCss = ['slate', 'amber', 'red', 'violet']
  .map((name) => readFileSync(new URL(`${name}.css`, radixDirectory), 'utf8'))
  .join('\n')
  .toLowerCase();

describe.each(Object.entries(THEMES))('%s theme tokens', (themeName, tokens) => {
  it('reads every color as a #rrggbb value', () => {
    for (const [name, value] of Object.entries(tokens)) {
      if (name.startsWith('--color-')) {
        expect(value, name).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });
  it('has the intended look: light slate surfaces, or dark navy ones (product rule)', () => {
    for (const surface of SURFACES) {
      const lum = luminance(tokens[surface]);
      if (themeName === 'light') expect(lum, surface).toBeGreaterThan(0.85);
      else expect(lum, surface).toBeLessThan(0.03);
    }
    if (themeName === 'dark') {
      for (const surface of SURFACES) {
        const blue = Number.parseInt(tokens[surface].slice(5, 7), 16);
        expect(blue, surface).toBeGreaterThan(Number.parseInt(tokens[surface].slice(1, 3), 16));
      }
    }
    const accent = tokens['--color-accent'];
    expect(Number.parseInt(accent.slice(1, 3), 16)).toBeGreaterThan(
      Number.parseInt(accent.slice(5, 7), 16),
    );
  });
  it.each(textPairs)('%s on %s has contrast of at least 4.5:1 (R3)', (color, surface) => {
    expect(contrast(tokens, color, surface)).toBeGreaterThanOrEqual(4.5);
  });
  it('keeps dark text on the amber button at least 4.5:1, also on hover', () => {
    expect(contrast(tokens, '--color-on-accent', '--color-accent')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tokens, '--color-on-accent', '--color-accent-strong')).toBeGreaterThanOrEqual(
      4.5,
    );
  });
  it.each(SURFACES)('keeps control edges and the focus ring at least 3:1 on %s', (surface) => {
    expect(contrast(tokens, '--color-control-edge', surface)).toBeGreaterThanOrEqual(3);
    expect(contrast(tokens, '--color-focus', surface)).toBeGreaterThanOrEqual(3);
  });
  it('sets the control size to at least 44 px and body type to at least 16 px (R4)', () => {
    expect(Number.parseInt(tokens['--control-min-size'], 10)).toBeGreaterThanOrEqual(44);
    expect(Number.parseFloat(tokens['--font-size-base']) * 16).toBeGreaterThanOrEqual(16);
  });
  it('keeps nothing essential below 13 px', () => {
    for (const name of ['--font-size-small', '--font-size-meta', '--font-size-section']) {
      expect(Number.parseFloat(tokens[name]) * 16, name).toBeGreaterThanOrEqual(13);
    }
  });
});
describe('light tokens and Radix Colors', () => {
  it('takes every token marked "radix <name>-<step>" from the package value', () => {
    const marked = [...tokensCss.matchAll(/(#[0-9a-f]{6});\s*\/\* radix ([a-z]+)-(\d+) \*\//g)];
    expect(marked.length).toBeGreaterThanOrEqual(8);
    for (const [, hex, name, step] of marked) {
      expect(radixCss, `${name}-${step}`).toContain(`--${name}-${step}: ${hex}`);
    }
  });
});
describe('base styles', () => {
  it('give every kind of interactive control the minimum size from the token (R4)', () => {
    const rule = baseCss.slice(
      baseCss.indexOf('/* R4'),
      baseCss.indexOf('}', baseCss.indexOf('/* R4')),
    );
    for (const selector of ['button', "[role='button']", 'a.control', 'select', 'summary']) {
      expect(rule).toContain(selector);
    }
    expect(rule).toContain('min-width: var(--control-min-size)');
    expect(rule).toContain('min-height: var(--control-min-size)');
  });

  it('use only colors from the tokens, never a hard-coded color', () => {
    expect(baseCss).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(baseCss).not.toMatch(/\brgb\(/i);
  });

  it('show a visible keyboard focus ring', () => {
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--color-focus\)/);
  });
});

describe('component styles', () => {
  it('use only colors from the tokens, never a hard-coded color', () => {
    expect(componentsCss).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(componentsCss).not.toMatch(/\brgb\(/i);
  });

  it('only use token colors that were checked for contrast against every surface', () => {
    const used = new Set(
      [...componentsCss.matchAll(/var\((--color-[a-z-]+)\)/g)].map((match) => match[1]),
    );
    const checked = new Set([
      ...TEXT_COLORS,
      ...SURFACES,
      '--color-control-edge',
      '--color-focus',
      '--color-on-accent',
      '--color-accent',
      '--color-accent-strong',
      '--color-hairline',
    ]);
    for (const name of used) {
      expect(checked.has(name), name).toBe(true);
    }
  });

  it('style a badge for every tone the code can produce', () => {
    for (const tone of ['live', 'replay', 'sample', 'notice']) {
      expect(componentsCss).toContain(`data-tone='${tone}'`);
    }
    for (const level of ['low', 'elevated', 'high']) {
      expect(componentsCss).toContain(`.risk-${level}`);
    }
  });
});
