// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { SAFETY_LINE, stripSafetyLine } from '../src/lib/safety-line.ts';
import { sampleSlots, TONIGHT, EVENING, AFTER_DAWN } from './helpers/routes-section.ts';
import {
  EVANSTON,
  LAKEFRONT,
  claimButton,
  flow,
  live,
  open,
  passes,
  person,
  press,
  resetFlow,
  row,
  unstub,
  stores,
} from './helpers/claim-flow.ts';
/*
 * Spec 3 Task 9: refusals, the one amber button, boarding passes and wording
 * (R11, R13, R14, R39, R40, R41, R47).
 */
const TOUCH_WORDING = /\b(touch|handle|handling|pick up|catch|take|transport)\b/i;
const make = (id, routeId, start, end) => ({
  id,
  routeId,
  nightOf: TONIGHT,
  startsAt: start,
  endsAt: end,
  needed: 2,
  kind: 'regular',
  source: 'sample',
});
beforeEach(resetFlow);
afterEach(unstub);
describe('refusals', () => {
  it('says the slot was just filled, changes nothing and refreshes the list', async () => {
    const { section, claimStore } = await open('Ann');
    const loaded = await sampleSlots()(TONIGHT);
    const slot = loaded.slots.find((entry) => entry.id === EVANSTON);
    await claimStore.claim(slot, person('b'), EVENING);
    await claimStore.claim(slot, person('c'), EVENING);
    await press(claimButton(EVANSTON));
    expect(flow.container.querySelector('.route-refusal').textContent).toBe(
      'This slot was just filled. Pick another.',
    );
    expect(live()).toBe('This slot was just filled. Pick another.');
    expect(row(EVANSTON)).toBeNull();
    expect(passes()).toHaveLength(0);
    const mine = (await claimStore.list(TONIGHT)).filter((claim) => claim.personId !== 'b');
    expect(mine.some((claim) => claim.slotId === EVANSTON && claim.personId !== 'c')).toBe(false);
    section.stop();
  });
  it('closes the name step when a first claim is refused', async () => {
    // A store that does not tell the view about changes, so the view is stale on purpose.
    const base = stores().claimStore;
    const claimStore = { ...base, subscribe: () => () => {} };
    const { section } = await open(undefined, { claimStore });
    const loaded = await sampleSlots()(TONIGHT);
    const slot = loaded.slots.find((entry) => entry.id === EVANSTON);
    await claimStore.claim(slot, person('b'), EVENING);
    await claimStore.claim(slot, person('c'), EVENING);
    await press(claimButton(EVANSTON));
    expect(flow.container.querySelector('.name-step')).not.toBeNull();
    const form = flow.container.querySelector('.name-step');
    form.querySelector('input[type="text"]').value = 'Ann';
    await press(form.querySelector('button'));
    expect(flow.container.querySelector('.name-step')).toBeNull();
    expect(flow.container.querySelector('.route-refusal').textContent).toBe(
      'This slot was just filled. Pick another.',
    );
    section.stop();
  });
  it('shows no passes heading when the person holds nothing', async () => {
    const { section } = await open('Ann');
    expect(flow.container.querySelector('.passes')).toBeNull();
    expect(flow.container.textContent).not.toContain('My boarding passes');
    section.stop();
  });
  it('names the slot already held when windows overlap', async () => {
    const { section, claimStore, personStore } = await open('Ann');
    const loaded = await sampleSlots()(TONIGHT);
    const held = loaded.slots.find((entry) => entry.id === LAKEFRONT);
    await claimStore.claim(held, personStore.get(), EVENING);
    await press(claimButton(EVANSTON));
    expect(flow.container.querySelector('.route-refusal').textContent).toMatch(
      /^You already have Lakefront south, \d{1,2}:\d{2}(\s?[AP]M)? to \d{1,2}:\d{2}(\s?[AP]M)?\.$/,
    );
    expect(passes()).toHaveLength(1);
    section.stop();
  });
  it('says the slot has ended when the window closed before the tap', async () => {
    let current = EVENING;
    const { section } = await open('Ann', { now: () => current });
    current = AFTER_DAWN;
    await press(claimButton(EVANSTON));
    expect(live()).toBe('This slot has ended.');
    expect(flow.container.textContent).toContain('This slot has ended.');
    expect(passes()).toHaveLength(0);
    section.stop();
  });
  it('puts focus on the route name when the button is gone', async () => {
    const { section, claimStore } = await open('Ann');
    const loaded = await sampleSlots()(TONIGHT);
    const slot = loaded.slots.find((entry) => entry.id === EVANSTON);
    await claimStore.claim(slot, person('b'), EVENING);
    await claimStore.claim(slot, person('c'), EVENING);
    await press(claimButton(EVANSTON));
    const name = flow.container.querySelector(
      '.route-row[data-route-id="evanston-lakefront"] .route-name',
    );
    expect(document.activeElement).toBe(name);
    section.stop();
  });
});

describe('one amber button', () => {
  it('marks only the first open slot, the rest are quiet', async () => {
    const { section } = await open('Ann');
    const buttons = [...flow.container.querySelectorAll('.claim-button')];
    expect(buttons.length).toBeGreaterThan(1);
    expect(flow.container.querySelectorAll('button.primary')).toHaveLength(1);
    expect(buttons[0].classList.contains('primary')).toBe(true);
    section.stop();
  });
  it('keeps a single amber button while the name step is open', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    expect(flow.container.querySelectorAll('button.primary')).toHaveLength(1);
    section.stop();
  });
});

describe('one amber button with blocked rows', () => {
  it('skips a row that is blocked by a held slot and marks the next claimable one', async () => {
    const [first, second, third] = SAMPLE_ROUTES;
    const slots = [
      make('held', first.id, '2026-11-27T08:00:00Z', '2026-11-27T09:00:00Z'),
      make('blocked', second.id, '2026-11-27T08:30:00Z', '2026-11-27T09:30:00Z'),
      make('free', third.id, '2026-11-27T11:00:00Z', '2026-11-27T12:00:00Z'),
    ];
    const loadSlots = async () => ({
      routes: SAMPLE_ROUTES,
      slots,
      loaded: [{ id: 's', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    });
    const { section } = await open('Ann', { loadSlots });
    await press(claimButton('held'));
    expect(row('blocked').querySelector('.claim-button')).toBeNull();
    const amber = flow.container.querySelectorAll('button.primary');
    expect(amber).toHaveLength(1);
    expect(row('free').contains(amber[0])).toBe(true);
    section.stop();
  });
});

describe('hostile route names', () => {
  it('stay text in the hold reason, the refusal and the live region', async () => {
    const hostile = '<img src=x onerror="window.pwned=1">';
    const routes = SAMPLE_ROUTES.map((route, index) =>
      index === 0 ? { ...route, name: hostile } : route,
    );
    const base = await sampleSlots()(TONIGHT);
    const loadSlots = async () => ({ ...base, routes });
    const { section } = await open('Ann', { loadSlots });
    await press(claimButton(`${routes[0].id}:${TONIGHT}`));
    expect(flow.container.querySelector('img')).toBeNull();
    expect(live()).toContain(hostile);
    expect(flow.container.querySelector('.slot-hold').textContent).toContain(hostile);
    section.stop();
  });
});

describe('boarding passes', () => {
  it('shows the sample label, the safety line, the start, the level and the name', async () => {
    const { section } = await open('Ann');
    await press(claimButton(EVANSTON));
    const pass = passes()[0];
    expect(pass.querySelector('.pass-title').textContent).toBe('Evanston lakefront');
    expect(pass.textContent).toContain('Sample data');
    expect(pass.textContent).toContain(SAFETY_LINE);
    expect(pass.textContent).toMatch(/Start: /);
    expect(pass.textContent).toMatch(/\d{1,2}:\d{2}.* to \d{1,2}:\d{2}/);
    expect(pass.querySelector('.risk-badge')?.textContent).toMatch(/^(Low|Elevated|High)$/);
    expect(pass.textContent).toContain('Ann');
    expect(flow.container.querySelector('.passes h2').textContent).toBe('My boarding passes');
    section.stop();
  });
  it('shows the safety line and the sample label in every slot detail', async () => {
    const { section } = await open('Ann');
    const lines = [...flow.container.querySelectorAll('.slot-line')];
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      const details = line.querySelector('.slot-details');
      expect(details.querySelector('.safety-line').textContent).toBe(SAFETY_LINE);
      expect(details.querySelector('.slot-sample').textContent).toBe('Sample data');
    }
    section.stop();
  });
  it('orders passes by start time, then slot ID', async () => {
    const routes = SAMPLE_ROUTES;
    const slots = [
      make('late', routes[0].id, '2026-11-27T11:00:00Z', '2026-11-27T12:00:00Z'),
      make('early', routes[1].id, '2026-11-27T08:00:00Z', '2026-11-27T09:00:00Z'),
    ];
    const loadSlots = async () => ({
      routes,
      slots,
      loaded: [{ id: 's', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    });
    const { section } = await open('Ann', { loadSlots });
    await press(claimButton('late'));
    await press(claimButton('early'));
    expect(passes().map((pass) => pass.dataset.slotId)).toEqual(['early', 'late']);
    section.stop();
  });
  it('renders a hostile name as text, never markup', async () => {
    const hostile = '<img src=x onerror="window.pwned=1">';
    const { section } = await open(hostile);
    await press(claimButton(EVANSTON));
    expect(flow.container.querySelector('img')).toBeNull();
    expect(passes()[0].textContent).toContain(hostile);
    expect(window.pwned).toBeUndefined();
    section.stop();
  });
});

describe('wording', () => {
  it('has no touch wording outside the safety line, in slot rows and passes', async () => {
    const { section } = await open('Ann');
    await press(claimButton(EVANSTON));
    expect(stripSafetyLine(flow.container.textContent)).not.toMatch(TOUCH_WORDING);
    expect(flow.container.textContent).not.toMatch(/!/);
    section.stop();
  });
  it('is read-only without a person store', async () => {
    const { section } = await open('Ann', { personStore: undefined });
    expect(flow.container.querySelector('.claim-button')).toBeNull();
    expect(flow.container.querySelectorAll('.slot-line').length).toBeGreaterThan(0);
    section.stop();
  });
});
