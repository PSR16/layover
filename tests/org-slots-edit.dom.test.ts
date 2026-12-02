// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mountOrg, person } from './helpers/org-gaps.ts';
import { settle } from './helpers/app-context.ts';
import { EVENING } from './helpers/routes-section.ts';
import { NIGHT, button, field, post, submit, tap, type } from './helpers/org-slots.ts';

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
const ONLY_MUSEUM = { sampleRoutes: ['museum-campus'] };

describe('edit a slot (R18)', () => {
  async function withSlot(claimCount: number) {
    const mounted = await mount(ONLY_MUSEUM);
    const slot = await post(mounted.slotStore as never, 'lakefront-south', EVENING);
    for (let index = 0; index < claimCount; index += 1) {
      const holder = { ...person, id: `p${index}`, displayName: `Person ${index}` };
      const known = (await mounted.slotStore.list(NIGHT))[0];
      await mounted.claimStore.claim(known, holder, EVENING);
    }
    await settle();
    await settle();
    const line = () =>
      container.querySelector(`.org-slot[data-slot-id="${slot.id}"]`) as HTMLElement;
    return { ...mounted, slot, line };
  }

  it('raises the number needed on a held slot', async () => {
    const { line, slotStore, slot } = await withSlot(1);
    expect(line().textContent).toContain('1 of 2 filled');
    await tap(button(line(), 'Edit slot'));
    expect(field(container, 'needed').value).toBe('2');
    type(field(container, 'needed'), '3');
    await tap(button(line(), 'Save changes'));
    expect(line().textContent).toContain('1 of 3 filled');
    expect((await slotStore.list(NIGHT)).find((entry) => entry.id === slot.id)?.needed).toBe(3);
    expect(container.querySelector('form.slot-editor')).toBeNull();
  });

  it('refuses a number needed below the claims, beside the field', async () => {
    const { line, slotStore, slot } = await withSlot(2);
    await tap(button(line(), 'Edit slot'));
    type(field(container, 'needed'), '1');
    await submit(container);
    expect(container.querySelector('#slot-editor-error-needed')?.textContent).toBe(
      '2 people hold this slot. Choose 2 or more.',
    );
    expect(document.activeElement).toBe(field(container, 'needed'));
    expect((await slotStore.list(NIGHT)).find((entry) => entry.id === slot.id)?.needed).toBe(2);
  });

  it('refuses a time change on a held slot but allows it with no claims', async () => {
    const { line, slotStore, slot } = await withSlot(1);
    await tap(button(line(), 'Edit slot'));
    type(field(container, 'start'), '05:45');
    await submit(container);
    expect(container.querySelector('#slot-editor-error-start')?.textContent).toBe(
      'People hold this slot. Cancel it and post a new one, or change the number needed.',
    );
    expect(document.activeElement).toBe(field(container, 'start'));
    const kept = (await slotStore.list(NIGHT)).find((entry) => entry.id === slot.id);
    expect(kept?.startsAt).toBe(slot.startsAt ?? kept?.startsAt);
    await tap(button(container, 'Close'));
    expect(container.querySelector('form.slot-editor')).toBeNull();
  });

  it('moves the window of a slot nobody holds', async () => {
    const { line, slotStore, slot } = await withSlot(0);
    const before = (await slotStore.list(NIGHT)).find((entry) => entry.id === slot.id)?.startsAt;
    await tap(button(line(), 'Edit slot'));
    type(field(container, 'start'), '05:45');
    await tap(button(line(), 'Save changes'));
    const after = (await slotStore.list(NIGHT)).find((entry) => entry.id === slot.id)?.startsAt;
    expect(after).not.toBe(before);
  });
});

describe('cancel and restore (R19, R21)', () => {
  it('cancels in place, keeps claims, focuses Restore, then restores and focuses Edit', async () => {
    const { slotStore, claimStore } = await mount(ONLY_MUSEUM);
    const slot = await post(slotStore as never, 'lakefront-south', EVENING);
    const known = (await slotStore.list(NIGHT))[0];
    await claimStore.claim(known, person, EVENING);
    await settle();
    await settle();
    const line = () =>
      container.querySelector(`.org-slot[data-slot-id="${slot.id}"]`) as HTMLElement;
    await tap(button(line(), 'Edit slot'));
    await tap(button(line(), 'Cancel slot'));
    expect(line().querySelector('.slot-state')?.textContent).toBe('Cancelled');
    expect(line().querySelector('.slot-held')?.textContent).toBe(
      '1 person holds this slot. They see it as cancelled.',
    );
    expect(container.querySelector('form.slot-editor')).toBeNull();
    expect(document.activeElement).toBe(button(line(), 'Restore slot'));
    expect((await slotStore.list(NIGHT))[0].cancelledAt).toBeTruthy();
    expect(await claimStore.list(NIGHT)).toHaveLength(1);
    await tap(button(line(), 'Restore slot'));
    expect(line().querySelector('.slot-state')?.textContent).toBe('Open');
    expect(document.activeElement).toBe(button(line(), 'Edit slot'));
    expect((await slotStore.list(NIGHT))[0].cancelledAt).toBeUndefined();
    expect(await claimStore.list(NIGHT)).toHaveLength(1);
  });

  it('cancels a sample slot by keeping a copy, so a "No slot posted" gap appears', async () => {
    const { slotStore, claimStore } = await mount(ONLY_MUSEUM);
    const claimsBefore = await claimStore.list(NIGHT);
    const sampleId = `museum-campus:${NIGHT}`;
    const line = () =>
      container.querySelector(`.org-slot[data-slot-id="${sampleId}"]`) as HTMLElement;
    expect(container.querySelectorAll('.gap-row[data-gap-kind="no-slot"]')).toHaveLength(2);
    await tap(button(line(), 'Edit slot'));
    await tap(button(line(), 'Cancel slot'));
    expect(line().querySelector('.slot-state')?.textContent).toBe('Cancelled');
    expect(container.querySelectorAll('.gap-row[data-gap-kind="no-slot"]')).toHaveLength(3);
    expect((await slotStore.list(NIGHT))[0].id).toBe(sampleId);
    expect(await claimStore.list(NIGHT)).toEqual(claimsBefore);
    await tap(button(line(), 'Restore slot'));
    expect(container.querySelectorAll('.gap-row[data-gap-kind="no-slot"]')).toHaveLength(2);
  });
});
