// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { sampleSlots, TONIGHT, EVENING } from './helpers/routes-section.ts';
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
} from './helpers/claim-flow.ts';
/*
 * Spec 3 Task 10: release and undo (R15, R16). Memory stores and a fake clock; no network.
 */
beforeEach(resetFlow);
afterEach(unstub);
const releaseButton = () => flow.container.querySelector('.release-button');
const undoButton = () => flow.container.querySelector('.undo-button');
const releasedItem = () => flow.container.querySelector('.pass-released');
async function claimed(name = 'Ann') {
  const made = await open(name);
  await press(claimButton(EVANSTON));
  return made;
}
async function slotOf(id: string) {
  const loaded = await sampleSlots()(TONIGHT);
  return loaded.slots.find((entry) => entry.id === id);
}
describe('releasing a slot', () => {
  it('releases in one tap with no dialog and shows Released. Undo in the pass place', async () => {
    const { section, claimStore } = await claimed();
    flow.taps = 0;
    await press(releaseButton());
    expect(flow.taps).toBe(1);
    expect((await claimStore.list(TONIGHT)).some((claim) => claim.slotId === EVANSTON)).toBe(false);
    expect(passes()).toHaveLength(0);
    expect(releasedItem().querySelector('.released-text').textContent).toMatch(
      /^Released\. Evanston lakefront, /,
    );
    expect(undoButton().textContent).toBe('Undo');
    expect(flow.container.querySelector('dialog, [role="dialog"]')).toBeNull();
    section.stop();
  });
  it('returns the slot to open in the same list, with its Claim slot button', async () => {
    const { section } = await claimed();
    await press(releaseButton());
    expect(row(EVANSTON).querySelector('.slot-claimed')).toBeNull();
    expect(claimButton(EVANSTON)).not.toBeNull();
    expect(row(EVANSTON).querySelector('.slot-filled').textContent).toBe('0 of 2 filled');
    section.stop();
  });
  it('moves focus to Undo and announces politely', async () => {
    const { section } = await claimed();
    await press(releaseButton());
    expect(document.activeElement).toBe(undoButton());
    expect(live()).toMatch(/^Released Evanston lakefront, /);
    section.stop();
  });
  it('never calls fetch', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    const { section } = await claimed();
    await press(releaseButton());
    await press(undoButton());
    expect(spy).not.toHaveBeenCalled();
    section.stop();
  });
  it('can be operated with the keyboard: both controls are real buttons', async () => {
    const { section } = await claimed();
    expect(releaseButton().tagName).toBe('BUTTON');
    await press(releaseButton());
    expect(undoButton().tagName).toBe('BUTTON');
    expect(undoButton().tabIndex).toBeGreaterThanOrEqual(0);
    section.stop();
  });
});
describe('undoing a release', () => {
  it('restores the claim and puts focus on the pass', async () => {
    const { section, claimStore, personStore } = await claimed();
    await press(releaseButton());
    await press(undoButton());
    const mine = (await claimStore.list(TONIGHT)).filter(
      (claim) => claim.personId === personStore.get().id,
    );
    expect(mine.map((claim) => claim.slotId)).toEqual([EVANSTON]);
    expect(releasedItem()).toBeNull();
    expect(passes()).toHaveLength(1);
    expect(document.activeElement).toBe(passes()[0].querySelector('.pass-title'));
    section.stop();
  });
  it('is refused with a sentence when the slot filled meanwhile', async () => {
    const { section, claimStore } = await claimed();
    await press(releaseButton());
    const slot = await slotOf(EVANSTON);
    await claimStore.claim(slot, person('b'), EVENING);
    await claimStore.claim(slot, person('c'), EVENING);
    await press(undoButton());
    expect(releasedItem().querySelector('.released-text').textContent).toBe(
      'Someone else took this slot. Pick another.',
    );
    expect(undoButton()).toBeNull();
    expect(passes()).toHaveLength(0);
    expect(live()).toBe('Someone else took this slot. Pick another.');
    expect(document.activeElement).toBe(releasedItem().querySelector('.released-text'));
    expect(row(EVANSTON)).toBeNull();
    section.stop();
  });
  it('is dropped when the person starts another claim', async () => {
    const { section } = await claimed();
    await press(releaseButton());
    await press(claimButton(LAKEFRONT));
    expect(passes()).toHaveLength(1);
    expect(releasedItem()).toBeNull();
    section.stop();
  });
  it('is refused when another held slot now overlaps', async () => {
    const { section, claimStore, personStore } = await claimed();
    await press(releaseButton());
    await claimStore.claim(await slotOf(LAKEFRONT), personStore.get(), EVENING);
    await press(undoButton());
    expect(releasedItem().querySelector('.released-text').textContent).toMatch(
      /^You already have Lakefront south, /,
    );
    section.stop();
  });
});
describe('release when storage fails', () => {
  it('keeps the pass and says the change was not saved', async () => {
    const { section, claimStore } = await claimed();
    claimStore.release = async () => ({ status: 'storage-failed' as const });
    await press(releaseButton());
    expect(passes()).toHaveLength(1);
    expect(flow.container.querySelector('.route-refusal').textContent).toBe(
      'Could not save your claim. Try again.',
    );
    expect(document.activeElement).toBe(releaseButton());
    section.stop();
  });
});
