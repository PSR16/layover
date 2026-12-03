// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadSlots, createSampleSlotSource } from '../src/api/slot-sources.ts';
import { CHICAGO } from '../src/config/city.ts';
import { isDemoPerson } from '../src/lib/demo-seed.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { settle } from './helpers/app-context.ts';
import { HOSTILE, mountOrg, queries, type Options } from './helpers/org-gaps.ts';
import { EVENING, TONIGHT } from './helpers/routes-section.ts';
let container: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  container = document.querySelector('#app') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
async function mount(options?: Options) {
  const mounted = await mountOrg(container, options);
  stops.push(mounted.stop);
  return mounted;
}
const demoButton = () => container.querySelector<HTMLButtonElement>('.demo-button');
const personRows = () => [...container.querySelectorAll<HTMLElement>('.person-row')];
const { sentences } = queries(document.body);
async function tap(button: HTMLElement | null) {
  button?.click();
  for (let round = 0; round < 6; round += 1) await settle();
}
async function slotsOf() {
  const source = createSampleSlotSource(() => EVENING, CHICAGO);
  return (await loadSlots(TONIGHT, [source])).slots;
}
describe('the People list (R24)', () => {
  it('says why it is empty and what to do, with no row', async () => {
    await mount();
    expect(personRows()).toHaveLength(0);
    const status = container.querySelector('[aria-label="People"] .board-status');
    expect(status?.textContent).toBe(
      'Nobody holds a slot tonight. Load demo claims to see this list filled.',
    );
  });
  it('lists demo people with a sample label and their slot lines', async () => {
    await mount();
    await tap(demoButton());
    const rows = personRows();
    expect(rows.length).toBeGreaterThan(0);
    // Everyone listed is sample data, so the heading says so once and the rows stay clean.
    const labels = container.querySelectorAll('[aria-label="People"] [data-tone="sample"]');
    expect([...labels].map((label) => label.textContent)).toEqual(['Sample data']);
    expect(labels[0].closest('.routes-header')).not.toBeNull();
    for (const row of rows) {
      expect(row.querySelectorAll('.person-slot').length).toBeGreaterThan(0);
    }
  });
  it('labels each sample person when a real person is listed too', async () => {
    const { context, claimStore } = await mount();
    const personStore = context.personStore as NonNullable<typeof context.personStore>;
    personStore.save('Sam', false);
    await claimStore.claim((await slotsOf())[0], personStore.get() as never, EVENING);
    await settle();
    await tap(demoButton());
    const sampleRows = personRows().filter((row) => row.querySelector('[data-tone="sample"]'));
    expect(sampleRows.length).toBeGreaterThan(0);
    expect(
      container.querySelector('[aria-label="People"] .routes-header [data-tone="sample"]'),
    ).toBeNull();
    expect(personRows().some((row) => row.textContent?.includes('Sam'))).toBe(true);
  });
  it('sits after the routes and before the places', async () => {
    await mount();
    const labels = [...container.querySelectorAll('section')].map((node) =>
      node.getAttribute('aria-label'),
    );
    expect(labels.indexOf('People')).toBe(labels.indexOf('Routes') + 1);
    expect(labels.indexOf('People')).toBe(labels.indexOf('Places') - 1);
  });
  it('writes the person store for this device, and the volunteer view shows it', async () => {
    const { context, claimStore } = await mount();
    const personStore = context.personStore as NonNullable<typeof context.personStore>;
    personStore.save('Sam', false);
    const slots = await slotsOf();
    await claimStore.claim(slots[0], personStore.get() as never, EVENING);
    await settle();
    const box = container.querySelector<HTMLInputElement>('input[aria-label="Trained: Sam"]');
    expect(box?.closest('label')?.textContent).toBe('Trained');
    await tap(box);
    expect(personStore.get()?.trained).toBe(true);
    expect(context.rosterStore?.list()).toEqual([]);
    const volunteer = document.createElement('div');
    stops.push(renderVolunteerView(volunteer, context) ?? (() => {}));
    await settle();
    const own = volunteer.querySelector<HTMLInputElement>('.person-details input[type="checkbox"]');
    expect(own?.checked).toBe(true);
  });
  it('shows no death or bird numbers and no handling words', async () => {
    await mount();
    await tap(demoButton());
    const text = container.querySelector('[aria-label="People"]')?.textContent ?? '';
    expect(text).not.toMatch(/birds|dead|death|touch|catch|handle/i);
  });
});
describe('demo claims (R25)', () => {
  it('shows real gaps from the sample slots without loading anything', async () => {
    const { claimStore } = await mount();
    expect(sentences().length).toBeGreaterThan(0);
    const claims = await claimStore.list(TONIGHT);
    expect(claims.some((claim) => isDemoPerson(claim.personId))).toBe(false);
    expect(demoButton()?.textContent).toBe('Load demo claims');
  });
  it('loads demo people through the claim store, labels them, and shrinks the gaps', async () => {
    const { claimStore, context } = await mount();
    const before = sentences().join('|');
    await tap(demoButton());
    const claims = await claimStore.list(TONIGHT);
    expect(claims.filter((claim) => isDemoPerson(claim.personId)).length).toBeGreaterThan(0);
    expect(sentences().join('|')).not.toBe(before);
    expect(demoButton()?.textContent).toBe('Clear demo claims');
    expect(context.rosterStore?.list().length).toBe(5);
    expect(personRows().filter((row) => row.querySelector('input')).length).toBeGreaterThan(0);
    expect(container.querySelector('.routes-header [data-tone="sample"]')).not.toBeNull();
  });
  it('loading twice leaves the same claims as loading once', async () => {
    const pairs = async (store: { list: (night: string) => Promise<never[]> }) =>
      ((await store.list(TONIGHT)) as Array<{ slotId: string; personId: string }>)
        .map((claim) => `${claim.slotId}/${claim.personId}`)
        .sort();
    const first = await mount();
    await tap(demoButton());
    const once = await pairs(first.claimStore);
    first.stop();
    stops = [];
    const second = await mount();
    const button = demoButton();
    button?.click();
    button?.click();
    for (let round = 0; round < 6; round += 1) await settle();
    expect(await pairs(second.claimStore)).toEqual(once);
    expect(once.length).toBeGreaterThan(0);
  });
  it('clear releases only demo claims and keeps the real ones', async () => {
    const { claimStore, context } = await mount();
    const slots = await slotsOf();
    const real = { id: 'real-1', displayName: 'Real Rae', trained: false };
    const before = await claimStore.list(TONIGHT);
    await claimStore.claim(slots[2], real, EVENING);
    await tap(demoButton());
    await tap(demoButton());
    const after = await claimStore.list(TONIGHT);
    expect(after.some((claim) => isDemoPerson(claim.personId))).toBe(false);
    expect(after.some((claim) => claim.personId === 'real-1')).toBe(true);
    expect(after).toHaveLength(before.length + 1);
    expect(context.rosterStore?.list()).toEqual([]);
    expect(demoButton()?.textContent).toBe('Load demo claims');
  });
  it('Trained on a demo person writes the roster, not the person store', async () => {
    const { context } = await mount();
    await tap(demoButton());
    const box = container.querySelector<HTMLInputElement>('input[aria-label="Trained: Teo"]');
    const was = box?.checked;
    await tap(box);
    expect(context.rosterStore?.list().find((entry) => entry.id === 'demo-2')?.trained).toBe(!was);
    expect(context.personStore?.get()).toBeNull();
  });
  it('shows a Trained change made elsewhere on the roster', async () => {
    const { context } = await mount();
    await tap(demoButton());
    const box = () =>
      container.querySelector<HTMLInputElement>('input[aria-label="Trained: Mara"]');
    expect(box()?.checked).toBe(true);
    context.rosterStore?.setTrained('demo-1', false);
    for (let round = 0; round < 4; round += 1) await settle();
    expect(box()?.checked).toBe(false);
  });
  it('follows a claim made in another view without a reload', async () => {
    const { context, claimStore } = await mount();
    const slots = await slotsOf();
    const person = { id: 'live-1', displayName: 'Lee', trained: false };
    await claimStore.claim(slots[1], person, EVENING);
    for (let round = 0; round < 4; round += 1) await settle();
    expect(personRows().some((row) => row.textContent?.includes('Volunteer'))).toBe(true);
    expect(context.claimStore).toBe(claimStore);
  });
});
describe('safety and keyboard', () => {
  it('shows a hostile name as text, never as markup', async () => {
    const { context, claimStore } = await mount();
    context.personStore?.save(HOSTILE.slice(0, 40), false);
    const slots = await slotsOf();
    await claimStore.claim(slots[0], context.personStore?.get() as never, EVENING);
    await settle();
    expect(container.querySelector('.person-row img, .person-row script')).toBeNull();
    expect(personRows().some((row) => row.textContent?.includes('<img'))).toBe(true);
  });
  it('works from the keyboard: the buttons are real buttons and focus stays after a toggle', async () => {
    await mount();
    const button = demoButton() as HTMLButtonElement;
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    button.focus();
    await tap(button);
    expect(document.activeElement?.className).toBe('demo-button');
    const box = container.querySelector<HTMLInputElement>('input[aria-label="Trained: Teo"]');
    box?.focus();
    await tap(box);
    expect((document.activeElement as HTMLElement).dataset.focusKey).toBe('trained:demo-2');
  });
  it('is not amber and stops listening when the view stops', async () => {
    const { context, claimStore, stop } = await mount();
    expect(demoButton()?.classList.contains('primary')).toBe(false);
    stop();
    stops = [];
    const before = container.innerHTML;
    context.rosterStore?.addDemoPeople();
    await claimStore.list(TONIGHT);
    await settle();
    expect(container.innerHTML).toBe(before);
  });
});
