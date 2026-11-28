// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startApp } from '../src/app.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { SAFETY_LINE, stripSafetyLine } from '../src/lib/safety-line.ts';
import { createMemoryClaimStore } from '../src/store/local-claim-store.ts';
import { createPersonStore } from '../src/store/person-store.ts';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { fakeLoaders, settle } from './helpers/app-context.ts';
import { realBuildings } from './helpers/buildings.ts';
import { EVENING, sampleSlots, TONIGHT } from './helpers/routes-section.ts';
/*
 * Spec 3 Task 11 (R30, R47, R49, R50): one scan across the whole volunteer view in every state.
 * The safety line is removed by exact match first, so a changed line stays in the text and fails.
 */
const TOUCH_WORDING =
  /\b(touch|touched|touching|handle|handling|pick up|picking up|catch|catching|take|taking|transport|transporting)\b/i;
const BANNED_WORDS =
  /\b(seamless|empower|unlock|elevate|journey|delve|leverage|robust|let's|simply|welcome to)\b|\bjust\b(?! filled)/i;
const PLACEHOLDER = /coming soon|will appear here|lorem|\bbirds? at risk\b|\bscore\b/i;
const BUTTON_VERBS = /^(Claim|Release|Undo|Retry|Save|Show|Hide|Details)\b/;
let root: HTMLElement;
let stop: () => void = () => {};
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  root = document.querySelector('#app') as HTMLElement;
  window.location.hash = '';
});
afterEach(() => stop());
interface Options {
  name?: string;
  buildings?: ReturnType<typeof realBuildings>;
  loadSlots?: (nightOf: string) => Promise<any>;
  replay?: boolean;
}
async function open({ name, buildings = realBuildings(), loadSlots, replay }: Options = {}) {
  const personStore = createPersonStore({ storage: null, eventTarget: null });
  if (name) personStore.save(name, false);
  const claimStore = createMemoryClaimStore({
    sampleClaims: (nightOf) => (nightOf === TONIGHT ? sampleClaimsFor(nightOf) : []),
  });
  stop = startApp({
    root,
    browserWindow: window,
    deps: {
      loaders: fakeLoaders(),
      loadBuildings: async () => ({ buildings, loaded: [], failed: [] }),
      loadSlots: loadSlots ?? sampleSlots(),
      claimStore,
      personStore,
      now: () => EVENING,
    },
  });
  window.location.hash = '#volunteer';
  await settle();
  await settle();
  if (replay) await chooseReplayNight();
}
async function chooseReplayNight() {
  const select = root.querySelector('select') as HTMLSelectElement;
  select.value = findReplayNight('news-2023-10-04').id;
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  await settle();
  await settle();
}
async function press(button: Element | null) {
  (button as HTMLElement).click();
  await settle();
  await settle();
}
const claimButtons = () => [...root.querySelectorAll<HTMLElement>('.claim-button')];
/** Visible text plus every attribute that screen readers or tooltips read. */
function everyWord(): string {
  const attributes = [...root.querySelectorAll('[aria-label], [title], [placeholder], [alt]')]
    .flatMap((node) =>
      ['aria-label', 'title', 'placeholder', 'alt'].map((key) => node.getAttribute(key)),
    )
    .filter(Boolean);
  return [root.textContent, ...attributes].join('\n');
}
const STARTS_LOWERCASE = /^[a-z]/;
const isShouting = (label: string) =>
  label.split(' ').filter((word) => word.length > 1 && word === word.toUpperCase()).length >= 2;
function expectLabelledFields() {
  for (const input of root.querySelectorAll<HTMLInputElement>('input, select')) {
    const labelled = input.labels?.length || input.getAttribute('aria-label');
    expect(labelled, `${input.tagName} ${input.id}`).toBeTruthy();
  }
}
/** Place rows (spec 2) are disclosure rows named by the place, not action buttons. */
function expectVerbButtons() {
  for (const button of root.querySelectorAll('button')) {
    if (button.parentElement?.classList.contains('place-row')) continue;
    const label = button.getAttribute('aria-label') ?? button.textContent ?? '';
    expect(BUTTON_VERBS.test(label.trim()), label).toBe(true);
  }
}
function expectHeadingsInOrder() {
  const levels = [...root.querySelectorAll('h1, h2, h3, h4')].map((node) =>
    Number(node.tagName[1]),
  );
  for (let index = 1; index < levels.length; index += 1) {
    expect(levels[index] - levels[index - 1]).toBeLessThanOrEqual(1);
  }
}
type Setup = () => Promise<void>;
const STATES: Record<string, Setup> = {
  loading: () => open({ loadSlots: () => new Promise(() => {}) }),
  'tonight with slots': () => open({ name: 'Ann' }),
  claimed: async () => {
    await open({ name: 'Ann' });
    await press(claimButtons()[0]);
  },
  'released with undo': async () => {
    await open({ name: 'Ann' });
    await press(claimButtons()[0]);
    await press(root.querySelector('.release-button'));
  },
  'name step': async () => {
    await open();
    await press(claimButtons()[0]);
  },
  'details open': async () => {
    await open({ name: 'Ann' });
    for (const details of root.querySelectorAll('details')) details.open = true;
  },
  failed: () =>
    open({
      loadSlots: async () => ({
        routes: SAMPLE_ROUTES,
        slots: [],
        loaded: [],
        failed: [{ id: 'sample', reason: 'x' }],
        dropped: 0,
      }),
    }),
  'partly failed': () =>
    open({
      loadSlots: async (nightOf) => ({
        ...(await sampleSlots()(nightOf)),
        failed: [{ id: 'other', reason: 'x' }],
      }),
    }),
  'replay night': () => open({ replay: true }),
  'places open': async () => {
    await open({ name: 'Ann', replay: true });
    for (const button of root.querySelectorAll<HTMLElement>('.route-places-button')) {
      await press(button);
    }
    for (const row of root.querySelectorAll<HTMLElement>('.place-row > button')) row.click();
  },
  'not rated': () => open({ name: 'Ann', buildings: [] }),
};
/** What proves each state is really on screen, so the scans below do not run on the wrong view. */
const PROOF: Record<string, (text: string) => boolean> = {
  loading: (text) => text.includes('Loading slots.'),
  'tonight with slots': () => claimButtons().length > 0,
  claimed: () => root.querySelector('.boarding-pass') !== null,
  'released with undo': () => root.querySelector('.undo-button') !== null,
  'name step': () => root.querySelector('.name-step input[type="text"]') !== null,
  'details open': () => root.querySelector('.person-details[open] .person-form') !== null,
  failed: (text) => text.includes('Could not load slots. Showing none. Retry.'),
  'partly failed': (text) => text.includes('Some slots could not be loaded. Retry.'),
  'replay night': (text) => text.includes('Replay night') && claimButtons().length === 0,
  'not rated': (text) => text.includes('Not rated'),
  'places open': () => root.querySelectorAll('.place-detail:not([hidden])').length > 0,
};
describe.each(Object.entries(STATES))('volunteer view proof, state: %s', (label, setup) => {
  it('is really in that state', async () => {
    await setup();
    expect(PROOF[label](root.textContent ?? '')).toBe(true);
  });
});
describe.each(Object.entries(STATES))('volunteer view, state: %s', (_label, setup) => {
  it('has no touch wording outside the safety line', async () => {
    await setup();
    expect(root.querySelector('.route-row, .board-status')).not.toBeNull();
    expect(TOUCH_WORDING.test(stripSafetyLine(everyWord()))).toBe(false);
  });
  it('has no banned words, exclamation marks, placeholders or bird numbers', async () => {
    await setup();
    const text = everyWord();
    expect(BANNED_WORDS.exec(text)?.[0]).toBeUndefined();
    expect(text).not.toContain('!');
    expect(PLACEHOLDER.exec(text)?.[0]).toBeUndefined();
  });
  it('uses native controls, real labels and no positive tabindex', async () => {
    await setup();
    expect(
      root.querySelectorAll('[tabindex]:not([tabindex="-1"]):not([tabindex="0"])'),
    ).toHaveLength(0);
    expect(
      root.querySelectorAll('[onclick], div[role="button"], span[role="button"]'),
    ).toHaveLength(0);
    expectLabelledFields();
    expectVerbButtons();
  });
  it('keeps headings in order and starts sentences in sentence case', async () => {
    await setup();
    expectHeadingsInOrder();
    for (const node of root.querySelectorAll('button, summary, label, .claim-button')) {
      const label = (node.textContent ?? '').trim();
      if (label) expect(label, label).not.toMatch(STARTS_LOWERCASE);
      expect(isShouting(label), label).toBe(false);
    }
  });
});
describe('safety line on passes and slot details (R47)', () => {
  it('holds the line unchanged in every slot detail', async () => {
    await open({ name: 'Ann' });
    const lines = [...root.querySelectorAll('.slot-line')];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const found = line.querySelectorAll('.slot-details .safety-line');
      expect(found).toHaveLength(1);
      expect(found[0].textContent).toBe(SAFETY_LINE);
    }
  });
  it('holds the line unchanged on every boarding pass, and nowhere else', async () => {
    await open({ name: 'Ann' });
    await press(claimButtons()[0]);
    const passes = [...root.querySelectorAll('.boarding-pass')];
    expect(passes.length).toBeGreaterThan(0);
    for (const pass of passes) {
      expect(pass.querySelectorAll('.safety-line')).toHaveLength(1);
      expect(pass.querySelector('.safety-line')?.textContent).toBe(SAFETY_LINE);
    }
    const everywhere = root.textContent?.split(SAFETY_LINE).length ?? 1;
    const expected = passes.length + root.querySelectorAll('.slot-line').length;
    expect(everywhere - 1).toBe(expected);
  });
});
describe('focus after claim and release (R37, R49)', () => {
  it('moves focus to the new pass after a claim and to Undo after a release', async () => {
    await open({ name: 'Ann' });
    await press(claimButtons()[0]);
    expect(document.activeElement).toBe(root.querySelector('.boarding-pass .pass-title'));
    await press(root.querySelector('.release-button'));
    expect(document.activeElement).toBe(root.querySelector('.undo-button'));
  });
  it('puts boarding passes before the routes and Details last in tab order', async () => {
    await open({ name: 'Ann' });
    await press(claimButtons()[0]);
    const order = [...root.querySelectorAll('.boarding-pass, .route-list, .person-details')].map(
      (node) => node.className.split(' ')[0],
    );
    expect(order).toEqual(['boarding-pass', 'route-list', 'person-details']);
  });
});
