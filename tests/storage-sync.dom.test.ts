// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { createLocalClaimStore, CLAIMS_STORAGE_KEY } from '../src/store/local-claim-store.ts';
import { createPersonStore } from '../src/store/person-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';
import { TONIGHT, EVENING, sampleSlots } from './helpers/routes-section.ts';
import {
  EVANSTON,
  claimButton,
  flow,
  open,
  passes,
  person,
  press,
  resetFlow,
  row,
} from './helpers/claim-flow.ts';
import { settle } from './helpers/app-context.ts';
/*
 * Spec 3 Task 10: storage notices (R18, R19), updates from another tab (R20) and listener
 * cleanup. Local stores over a fake storage and a fake window; no network.
 */
beforeEach(resetFlow);
function localStores(storage = createFakeStorage(), win = createFakeWindow()) {
  const sampleClaims = (nightOf: string) => (nightOf === TONIGHT ? sampleClaimsFor(nightOf) : []);
  const claimStore = createLocalClaimStore({ storage, eventTarget: win, sampleClaims });
  const personStore = createPersonStore({ storage, eventTarget: win });
  personStore.save('Ann', false);
  return { storage, win, claimStore, personStore };
}
const notices = () =>
  [...flow.container.querySelectorAll('.storage-notice')].map((notice) => notice.textContent);
describe('storage notices', () => {
  it('says damaged saved claims were discarded, and starts empty', async () => {
    const stores = localStores();
    stores.storage.data.set(CLAIMS_STORAGE_KEY, '{not json');
    const { section } = await open(undefined, stores);
    expect(notices()).toEqual(['Saved claims could not be read. Starting empty.']);
    expect(passes()).toHaveLength(0);
    section.stop();
  });
  it('shows no notice when saved data is fine', async () => {
    const { section } = await open(undefined, localStores());
    expect(notices()).toEqual([]);
    section.stop();
  });
  it('says claims are not saved when storage is blocked, and keeps working in memory', async () => {
    const stores = localStores();
    stores.storage.failWrites = true;
    const { section } = await open(undefined, stores);
    await press(claimButton(EVANSTON));
    expect(notices()).toEqual(['Claims are not saved on this device.']);
    expect(passes()).toHaveLength(1);
    section.stop();
  });
  it('says it once when the person and the claims are both unsaved', async () => {
    const stores = localStores(createFakeStorage());
    stores.storage.failWrites = true;
    stores.personStore.save('Bea', false);
    const { section } = await open(undefined, stores);
    await press(claimButton(EVANSTON));
    expect(notices()).toHaveLength(1);
    section.stop();
  });
});
describe('another tab', () => {
  async function otherTabClaims(stores: ReturnType<typeof localStores>) {
    const other = createLocalClaimStore({ storage: stores.storage, eventTarget: null });
    const loaded = await sampleSlots()(TONIGHT);
    const slot = loaded.slots.find((entry) => entry.id === EVANSTON);
    await other.claim(slot, person('b'), EVENING);
    return slot;
  }
  it('redraws the list when the saved claims change', async () => {
    const stores = localStores();
    const { section } = await open(undefined, stores);
    expect(row(EVANSTON).querySelector('.slot-filled').textContent).toBe('0 of 2 filled');
    await otherTabClaims(stores);
    stores.win.fireStorage(CLAIMS_STORAGE_KEY);
    await settle();
    await settle();
    expect(row(EVANSTON).querySelector('.slot-filled').textContent).toBe('1 of 2 filled');
    section.stop();
  });
  it('ignores storage events for other keys', async () => {
    const stores = localStores();
    const { section } = await open(undefined, stores);
    await otherTabClaims(stores);
    stores.win.fireStorage('something.else');
    await settle();
    expect(row(EVANSTON).querySelector('.slot-filled').textContent).toBe('0 of 2 filled');
    section.stop();
  });
  it('does not redraw when the saved claims did not change', async () => {
    const stores = localStores();
    const { section } = await open(undefined, stores);
    const list = flow.container.querySelector('.route-list');
    stores.win.fireStorage(CLAIMS_STORAGE_KEY);
    await settle();
    await settle();
    expect(flow.container.querySelector('.route-list')).toBe(list);
    section.stop();
  });
  it('keeps focus on the same control when it redraws', async () => {
    const stores = localStores();
    const { section } = await open(undefined, stores);
    claimButton(EVANSTON).focus();
    await otherTabClaims(stores);
    stores.win.fireStorage(CLAIMS_STORAGE_KEY);
    await settle();
    await settle();
    expect(document.activeElement).toBe(claimButton(EVANSTON));
    section.stop();
  });
  it('removes its listeners when the view stops, and does not redraw afterwards', async () => {
    const stores = localStores();
    const { section } = await open(undefined, stores);
    expect(stores.win.listeners.size).toBe(2);
    section.stop();
    expect(stores.win.listeners.size).toBe(0);
    const before = flow.container.innerHTML;
    await otherTabClaims(stores);
    stores.win.fireStorage(CLAIMS_STORAGE_KEY);
    await settle();
    expect(flow.container.innerHTML).toBe(before);
  });
});
