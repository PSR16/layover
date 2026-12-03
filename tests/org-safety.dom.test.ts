// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { SAFETY_LINE, stripSafetyLine } from '../src/lib/safety-line.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { ORG_PROOF, ORG_STATES, resetScene, stopScene, type Scene } from './helpers/org-scan.ts';
import {
  expectHeadingsInOrder,
  expectLabelledFields,
  expectSentenceCase,
  expectUniqueNames,
  expectVerbButtons,
} from './helpers/org-a11y.ts';

/*
 * Spec 4 Task 9 (R27, R28): one scan across the org view in every state, modelled on the spec 3
 * volunteer scan. The safety line is removed by exact match first, so a changed line stays in
 * the text and fails.
 */
const TOUCH_WORDING =
  /\b(touch|touched|touching|handle|handling|pick up|picking up|catch|catching|take|taking|transport|transporting)\b/i;
const BANNED_WORDS =
  /\b(seamless|empower|unlock|elevate|journey|delve|leverage|robust|let's|simply|welcome to)\b|\bjust\b(?! filled)/i;
const PLACEHOLDER = /coming soon|will appear here|lorem|\bbirds? at risk\b|\bscore (of |: ?)?\d/i;
// Existing groups and inspiration products (product.md). Plain credits to data sources are allowed.
const OTHER_NAMES =
  /audubon|collision monitors|lights out|flap\b|too good to go|olio|wildlife rescue|\bCBCM\b/i;
const BIRD_OR_DEATH_NUMBER =
  /(?<![\d-])\d{1,3}\s+(birds?|dead|deaths?|casualt\w*|killed|collisions?)\b/i;

beforeEach(() => resetScene());
afterEach(() => stopScene());

/** Visible text plus every attribute that screen readers or tooltips read. */
function everyWord(root: HTMLElement): string {
  const attributes = [...root.querySelectorAll('[aria-label], [title], [placeholder], [alt]')]
    .flatMap((node) =>
      ['aria-label', 'title', 'placeholder', 'alt'].map((key) => node.getAttribute(key)),
    )
    .filter(Boolean);
  return [root.textContent, ...attributes].join('\n');
}

describe.each(Object.entries(ORG_STATES))('org view proof, state: %s', (label, setup) => {
  it('is really in that state', async () => {
    const { root } = await setup();
    expect(ORG_PROOF[label](root)).toBe(true);
  });
});

describe.each(Object.entries(ORG_STATES))('org view, state: %s', (_label, setup) => {
  let scene: Scene;
  beforeEach(async () => {
    scene = await setup();
  });
  it('has no touch wording outside the safety line', () => {
    expect(scene.root.querySelector('.gap-row, .board-status, .org-route')).not.toBeNull();
    expect(TOUCH_WORDING.exec(stripSafetyLine(everyWord(scene.root)))?.[0]).toBeUndefined();
  });
  it('has no banned words, exclamation marks, placeholders or other names', () => {
    const text = everyWord(scene.root);
    expect(BANNED_WORDS.exec(text)?.[0]).toBeUndefined();
    expect(text).not.toContain('!');
    expect(PLACEHOLDER.exec(text)?.[0]).toBeUndefined();
    expect(OTHER_NAMES.exec(text)?.[0]).toBeUndefined();
    expect(BIRD_OR_DEATH_NUMBER.exec(text)?.[0]).toBeUndefined();
  });
  it('uses native controls, real labels and no positive tabindex', () => {
    const { root } = scene;
    expect(
      root.querySelectorAll('[tabindex]:not([tabindex="-1"]):not([tabindex="0"])'),
    ).toHaveLength(0);
    expect(
      root.querySelectorAll('[onclick], div[role="button"], span[role="button"]'),
    ).toHaveLength(0);
    expectLabelledFields(root);
    expectVerbButtons(root);
  });
  it('gives every control its own accessible name', () => {
    expect(() => expectUniqueNames(scene.root)).not.toThrow();
  });
  it('keeps headings in order, landmarks named and sentences in sentence case', () => {
    expectHeadingsInOrder(scene.root);
    expect(() => expectSentenceCase(scene.root)).not.toThrow();
    const sections = [...scene.root.querySelectorAll('section')];
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) expect(section.getAttribute('aria-label')).toBeTruthy();
    const names = sections.map((section) => section.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('numbers (R27)', () => {
  // Times, dates and staffing numbers are allowed in the sections the coordinator tools own.
  const TIME = /\d{1,2}:\d{2}/g;
  const DATE = /\d{4}-\d{2}-\d{2}/g;
  const STAFFING = [
    /\d{1,3} of \d{1,3} filled/g,
    /\d{1,3} more needed/g,
    /\d{1,3} people hold this slot/g,
    /\d{1,3} person holds this slot/g,
    /Choose \d{1,3} or more/g,
    /\d{1,3} people needed/g,
    /\d{1,3} demo claims/g,
  ];
  const OWNED = ['Coverage gaps', 'Routes', 'People'];
  function leftoverNumbers(root: HTMLElement): string[] {
    const found: string[] = [];
    for (const label of OWNED) {
      let text = root.querySelector(`[aria-label="${label}"]`)?.textContent ?? '';
      // Typed values in fields are not copy: only text nodes are read.
      text = [TIME, DATE, ...STAFFING].reduce((rest, pattern) => rest.replace(pattern, ' '), text);
      found.push(...(text.match(/\d+/g) ?? []).map((digits) => `${label}: ${digits}`));
    }
    return found;
  }
  it.each(Object.entries(ORG_STATES))(
    'shows only times and staffing in state: %s',
    async (_label, setup) => {
      const { root } = await setup();
      expect(leftoverNumbers(root)).toEqual([]);
    },
  );
});

describe('safety line in slot details (R27)', () => {
  it('has no slot details on the org view, so the line is never copied or reworded there', async () => {
    const { root } = await ORG_STATES['tonight with gaps']();
    expect(root.querySelectorAll('.slot-details, .safety-line')).toHaveLength(0);
    expect(root.textContent).not.toContain('Do not touch');
  });
  it('holds the line unchanged in every volunteer slot detail after coordinator changes', async () => {
    const { root, mounted } = await ORG_STATES['extra patrol posted']();
    const volunteer = document.createElement('main');
    document.body.append(volunteer);
    mounted.context.personStore?.save('Ann', false);
    const stopVolunteer = renderVolunteerView(volunteer, mounted.context);
    await settle();
    await settle();
    expect(root.querySelector('.surge-posted')).not.toBeNull();
    const lines = [...volunteer.querySelectorAll('.slot-line')];
    expect(lines.some((line) => line.textContent?.includes('Extra patrol'))).toBe(true);
    for (const line of lines) {
      const found = line.querySelectorAll('.slot-details .safety-line');
      expect(found).toHaveLength(1);
      expect(found[0].textContent).toBe(SAFETY_LINE);
    }
    stopVolunteer();
  });
});

describe('Retry buttons (R4, R28)', () => {
  it('names the gaps Retry and the routes Retry apart, each starting with the visible word', async () => {
    const { root } = await ORG_STATES['failed with retry']();
    const names = [...root.querySelectorAll('.routes-retry')].map((node) =>
      node.getAttribute('aria-label'),
    );
    expect(names).toEqual(['Retry loading coverage gaps', 'Retry loading routes']);
  });
});
