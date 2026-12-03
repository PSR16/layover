// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SAFETY_LINE } from '../src/lib/safety-line.ts';
import { settle } from './helpers/app-context.ts';
import {
  both,
  hold,
  passes,
  resetViews,
  slotLine,
  stopViews,
  summaries,
  views,
} from './helpers/volunteer-both.ts';
import { post } from './helpers/org-slots.ts';
import { EVENING, TONIGHT } from './helpers/routes-section.ts';
/*
 * Spec 4 Task 8 (R7, R9, R20, R26): the volunteer view after coordinator changes. The org view
 * and the volunteer view share one context, as the app does on one device.
 */
let org: HTMLElement;
let volunteer: HTMLElement;
beforeEach(() => {
  resetViews();
  ({ org, volunteer } = views);
});
afterEach(stopViews);
const reasonTexts = (scope: ParentNode) =>
  [...scope.querySelectorAll('.board-reasons li')].map((item) => item.textContent);
describe('night-wide reasons appear once (R26)', () => {
  it('keeps night reasons out of every route row, in both views', async () => {
    const mounted = await both();
    mounted.context.store.set({ sampleLevel: 'heavy' });
    await settle();
    await settle();
    const nightReasons = [
      ...volunteer.querySelectorAll('.night-reason, .night-details-body .board-reasons li'),
    ].map((node) => node.textContent);
    expect(nightReasons.length).toBeGreaterThan(0);
    for (const view of [volunteer, org]) {
      const rowReasons = [...view.querySelectorAll('.route-row .board-reasons li')].map(
        (node) => node.textContent,
      );
      for (const reason of rowReasons) expect(nightReasons).not.toContain(reason);
    }
    for (const row of volunteer.querySelectorAll('.route-row')) {
      const noReasons = row.querySelector('.board-reasons') === null;
      const fixed = row.textContent?.includes("Rated from tonight's conditions.");
      expect(fixed, row.textContent ?? '').toBe(noReasons);
    }
  });
  it('does not put one sentence on every row (a place fact may repeat on two routes)', async () => {
    await both();
    const rows = [...volunteer.querySelectorAll('.route-row')];
    const sets = rows.map((row) => new Set(reasonTexts(row)));
    const onEveryRow = (reason: string | null) => sets.every((set) => set.has(reason));
    const shared = [...sets[0]].filter(onEveryRow);
    expect(shared).toEqual([]);
  });
});
describe('Details controls (spec 3 follow-up A, R20)', () => {
  it('names every Details control by what it opens, with no two the same', async () => {
    await both();
    const names = summaries().map((node) => node.getAttribute('aria-label'));
    expect(names.length).toBeGreaterThan(2);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^Slot details, .+, \d{1,2}:\d{2}/);
  });
  it('shows the word Details on the first slot only and a mark on the rest', async () => {
    await both();
    const words = summaries().filter((node) => node.textContent === 'Details');
    expect(words).toHaveLength(1);
    expect(words[0]).toBe(summaries()[0]);
    for (const other of summaries().slice(1)) {
      expect(other.textContent).toBe('');
      expect(other.parentElement?.classList.contains('slot-details-mark')).toBe(true);
    }
  });
  it('keeps every control a native, tabbable element that opens the safety line', async () => {
    await both();
    for (const summary of summaries()) {
      expect(summary.hasAttribute('tabindex')).toBe(false);
      summary.focus();
      expect(document.activeElement).toBe(summary);
    }
    const details = summaries()[1].parentElement as HTMLDetailsElement;
    summaries()[1].click();
    expect(details.open).toBe(true);
    expect(details.querySelector('.safety-line')?.textContent).toBe(SAFETY_LINE);
  });
  it('names an extra patrol apart from a regular slot on the same route and window', async () => {
    const mounted = await both();
    const times = { startClock: '05:30', endClock: '06:30' };
    await post(mounted.slotStore, 'lakefront-south', EVENING, times);
    await mounted.slotStore.create(
      { routeId: 'lakefront-south', ...times, needed: 2, kind: 'surge' } as never,
      EVENING,
    );
    await settle();
    await settle();
    const names = summaries().map((node) => node.getAttribute('aria-label'));
    expect(new Set(names).size).toBe(names.length);
    expect(names.some((name) => name?.includes('extra patrol'))).toBe(true);
  });
});
describe('cancelled slots and passes (R9)', () => {
  it('removes a cancelled slot from open slots and keeps the person on a Cancelled pass', async () => {
    const mounted = await both();
    const slot = await post(mounted.slotStore, 'lakefront-south', EVENING);
    expect(slotLine(slot.id)).not.toBeNull();
    await hold(mounted, slot.id);
    expect(passes()).toHaveLength(1);
    expect(passes()[0].querySelector('.release-button')).not.toBeNull();
    await mounted.slotStore.cancel(slot.id, EVENING);
    await settle();
    await settle();
    expect(slotLine(slot.id)).toBeNull();
    const [pass] = passes();
    expect(pass.dataset.state).toBe('cancelled');
    expect(pass.textContent).toContain('Cancelled');
    expect(pass.textContent).toContain('This patrol was cancelled.');
    expect(pass.querySelectorAll('.safety-line')).toHaveLength(1);
    expect(pass.querySelector('.safety-line')?.textContent).toBe(SAFETY_LINE);
    expect(pass.querySelector('button')).toBeNull();
    expect(volunteer.querySelector('.live-region')?.textContent).toBe('This patrol was cancelled.');
  });
  it('brings the slot and a Release button back on Restore', async () => {
    const mounted = await both();
    const slot = await post(mounted.slotStore, 'lakefront-south', EVENING);
    await hold(mounted, slot.id);
    await mounted.slotStore.cancel(slot.id, EVENING);
    await settle();
    await mounted.slotStore.restore(slot.id, EVENING);
    await settle();
    await settle();
    expect(passes()[0].dataset.state).toBeUndefined();
    expect(passes()[0].querySelector('.release-button')).not.toBeNull();
    expect(passes()[0].textContent).not.toContain('cancelled');
    expect(slotLine(slot.id)?.querySelector('.slot-claimed')).not.toBeNull();
  });
  it('offers no Claim button on a cancelled slot, and a cancelled hold does not block another slot', async () => {
    const mounted = await both();
    const first = await post(mounted.slotStore, 'lakefront-south', EVENING);
    await hold(mounted, first.id);
    await mounted.slotStore.cancel(first.id, EVENING);
    await settle();
    await settle();
    expect(volunteer.querySelector(`[data-slot-id="${first.id}"] .claim-button`)).toBeNull();
    const other = await post(mounted.slotStore, 'evanston-lakefront', EVENING);
    const button = slotLine(other.id)?.querySelector<HTMLButtonElement>('.claim-button');
    expect(button).not.toBeNull();
    expect(slotLine(other.id)?.querySelector('.slot-hold')).toBeNull();
  });
});
describe('the volunteer view follows the coordinator (R7)', () => {
  it('shows an extra patrol posted from the org view, and drops it when cancelled there', async () => {
    const mounted = await both();
    mounted.context.store.set({ sampleLevel: 'heavy' });
    await settle();
    await settle();
    const before = volunteer.querySelectorAll('.slot-kind').length;
    (org.querySelector('.surge-post') as HTMLButtonElement).click();
    await settle();
    await settle();
    const kinds = [...volunteer.querySelectorAll('.slot-kind')].map((node) => node.textContent);
    expect(kinds).toHaveLength(before + 1);
    expect(kinds).toContain('Extra patrol');
    const [created] = (await mounted.slotStore.list(TONIGHT)) as { id: string }[];
    (org.querySelector(`[data-slot-id="${created.id}"] .slot-control`) as HTMLElement).click();
    await settle();
    const cancel = [...org.querySelectorAll<HTMLButtonElement>('button')].find(
      (node) => node.textContent === 'Cancel slot',
    );
    cancel?.click();
    await settle();
    await settle();
    expect(slotLine(created.id)).toBeNull();
    expect(volunteer.querySelectorAll('.slot-kind')).toHaveLength(before);
  });
  it('keeps focus on the same claim button when the slots change', async () => {
    const mounted = await both();
    const button = volunteer.querySelector('.claim-button') as HTMLButtonElement;
    const id = button.closest<HTMLElement>('.slot-line')?.dataset.slotId;
    button.focus();
    await post(mounted.slotStore, 'lakefront-south', EVENING);
    const now = document.activeElement as HTMLElement;
    expect(now.classList.contains('claim-button')).toBe(true);
    expect(now.closest<HTMLElement>('.slot-line')?.dataset.slotId).toBe(id);
  });
  it('keeps an open name step when another slot is posted', async () => {
    const mounted = await both('');
    (volunteer.querySelector('.claim-button') as HTMLButtonElement).click();
    await settle();
    expect(volunteer.querySelector('.name-step')).not.toBeNull();
    await post(mounted.slotStore, 'lakefront-south', EVENING);
    expect(volunteer.querySelector('.name-step')).not.toBeNull();
  });
});
describe('a name step on a slot that gets cancelled', () => {
  it('is gone for good, so a Restore does not bring the form back', async () => {
    const mounted = await both('');
    const slot = await post(mounted.slotStore, 'lakefront-south', EVENING);
    (slotLine(slot.id)?.querySelector('.claim-button') as HTMLButtonElement).click();
    await settle();
    expect(volunteer.querySelector('.name-step')).not.toBeNull();
    await mounted.slotStore.cancel(slot.id, EVENING);
    await settle();
    await settle();
    expect(volunteer.querySelector('.name-step')).toBeNull();
    await mounted.slotStore.restore(slot.id, EVENING);
    await settle();
    await settle();
    expect(volunteer.querySelector('.name-step')).toBeNull();
    expect(slotLine(slot.id)?.querySelector('.claim-button')).not.toBeNull();
  });
});
describe('hostile text stays inert', () => {
  it('shows a hostile person name on the pass as text', async () => {
    const mounted = await both('<img src=x onerror=pwned()>');
    const slot = await post(mounted.slotStore, 'lakefront-south', EVENING);
    await hold(mounted, slot.id);
    await mounted.slotStore.cancel(slot.id, EVENING);
    await settle();
    await settle();
    expect(passes()[0].textContent).toContain('<img');
    expect(volunteer.querySelector('img, script')).toBeNull();
    expect((window as never as { pwned?: number }).pwned).toBeUndefined();
  });
});
